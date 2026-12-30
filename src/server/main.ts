/**
 * The add-on's server: the web page (static/) and a JSON API over Home Assistant (live.ts: one connection, everything
 * in memory) or the demo house (store.ts). Inside the add-on it answers only Home Assistant's Ingress proxy; elsewhere
 * only this machine. Responses are gzipped when the browser takes it.
 *
 * A request that fails is a line in the add-on's log: its method, path, status and what it was told (answers.ts). What
 * a route throws answers 502 (Home Assistant failed); a body over the limit 413; a body that isn't JSON, or an address
 * that can't be read, 400.
 *
 *   node server.mjs            live: the Supervisor's API inside the add-on, else HA_URL + HA_TOKEN
 *   node server.mjs --demo     the demo house, in memory: saves change it until the server stops
 *                              (C4S_DEMO_AT=<a time, ISO 8601>: it stands still at that time, for the screenshots)
 *
 * GET api/meta, api/catalogue, api/devices, api/devices/<id>, api/devices/<id>/backups, api/entities.
 * GET api/devices/<id>/runs: what its buttons last did, its c4_device automation's runs that Home Assistant still has a
 *     trace of, newest first, in words (runs.ts). Read from Home Assistant each time; Studio keeps none.
 * GET api/remote-catalogue, api/remotes, api/remotes/<id>, api/remotes/<id>/backups: the SR250 and SR260 remotes and
 *     their c4_remote automations. GET api/remotes/<id>/move: a remote's older automations as one c4_remote set-up (a
 *     save with turnOff then turns them off).
 * GET api/events: server-sent events, state changes, "the list changed", button and key presses (live only).
 * GET api/z2m: the Zigbee2MQTT instances, the control4-z2m release each runs, the releases on offer, the last update.
 * GET api/getting-started: what is in place and what to do next, as steps (src/model/getting-started.ts), from the
 *     same checks as api/z2m, api/blueprints/<name>, api/devices and api/remotes.
 * GET api/blueprint (c4_device), api/blueprints/c4_remote, api/blueprints/c4_kp_led_notify: Home Assistant's copy
 *     against Studio's. GET api/blueprints/<name>/backups: the earlier copies Studio keeps of one (the last 10), each
 *     with how it differs from Studio's.
 * GET api/export: what Studio keeps for itself (finishes, engravings, each automation's earlier versions) as a file to
 *     save (export-import.ts). POST api/import ({text, replace, apply}) reads one back: what it would change, and with
 *     `apply` the change. Its body may be as large as an export gets (IMPORT_MAX_BYTES), not the usual 1 MB.
 * GET api/alert-catalogue: c4_kp_led_notify's inputs, for the LED alerts on a device's page (api/devices/<id> lists them).
 * GET api/report: for Report a problem, Studio's version, Home Assistant's, each Zigbee2MQTT's and its control4-z2m
 *     release, and the server's last 200 warnings and errors (server-log.ts), cleaned of the names Home Assistant knows,
 *     with those names for the page to clean its own part (report.ts). It answers without Home Assistant too.
 * GET api/devices/<id>/test: Test this device, for a Control4 device Studio can't set up that is in Zigbee2MQTT: who it
 *     is (Zigbee2MQTT's definition and exposes, the versions, its button positions), and the names its report must not
 *     show (device-test.ts).
 * POST, each one past the guard in routes.ts (POST only, with the X-C4S header: a form on another site cannot send
 *     one). Any other request to the API that isn't a GET is refused there, so a new POST route is an entry in its table.
 * POST api/devices/<id>/save, api/remotes/<id>/save, api/blueprint/install, api/blueprints/<name>/install, api/z2m/update.
 * POST api/blueprints/<name>/put-back ({at}): an earlier copy in place of Home Assistant's, which is kept as an install's is.
 * POST api/devices/<id>/alerts/save (a new LED alert or an edit), api/devices/<id>/alerts/<alert id>/remove.
 * POST api/devices/<id>/appearance: a device's finish and keycap engravings, kept by Studio (never in Home Assistant).
 * POST api/devices/<id>/setting: one of a device's own settings ({entity, value}), set in Home Assistant at once; it
 *     answers the state the device reported, and whether that is the value set.
 * POST api/devices/<id>/test/ask ({question}): one read-only question (c4_get) to a device under Test this device, and its
 *     answer; any question not on its fixed list is refused before anything is sent. POST api/devices/<id>/test/listen
 *     ({button, gesture, ms}): what the device sends while its button is pressed (device-test.ts).
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {fileURLToPath} from "node:url";

import fixtures from "../../test/fixtures/c4-device-automations.json";
import {readCatalogue} from "../model/catalogue";
import type {Inputs} from "../model/device-config";
import {gettingStarted} from "../model/getting-started";
import {capsOf, layoutText, parsePositions} from "../model/keycaps";
import type {ServerReport} from "../model/problem-report";
import {HAS_KEYCAPS} from "../model/profiles";
import {readRemoteRules} from "../model/remote-config";
import {OLDER_REMOTE_BLUEPRINTS, type OlderRemoteBlueprint} from "../model/remote-migration";
import {IMPORT_MAX_BYTES} from "../model/studio-export";
import {decoded, readBody, refuse, send, sendBody, sendFile, sendThrown} from "./answers";
import {type Appearances, fileAppearances, memoryAppearances} from "./appearance";
import {type Backups, fileBackups, memoryBackups} from "./backups";
import {
    type BlueprintBackups,
    copiesOf,
    fileBlueprintBackups,
    type Installing,
    installCopy,
    memoryBlueprintBackups,
    putBack,
    STUDIO_BLUEPRINTS,
} from "./blueprint-backups";
import {compareBlueprints} from "./blueprint-check";
import {DEMO_LOOKS, demoSnapshot} from "./demo";
import {demoTestDevices, demoUntested} from "./demo-test-device";
import {deviceTests} from "./device-test";
import {exportFile, exportName, importFile} from "./export-import";
import {startBlueprint, startFacts} from "./getting-started";
import {endpointFromEnv} from "./ha";
import {deviceDetail, devicePreviews, listDevices} from "./inventory";
import {alertsOf, removeAlert, saveAlert} from "./led-alerts";
import {type LiveStore, liveStore} from "./live";
import {movePlan, olderAutomationsOf, olderDefaults} from "./remote-move";
import {listRemotes, remoteDetail, remotePreviews} from "./remotes";
import {serverReport} from "./report";
import {postRoute} from "./routes";
import {recentRuns} from "./runs";
import {configHash} from "./save";
import {serverLog} from "./server-log";
import {demoStore, type InstalledBlueprint, type Store, type StudioBlueprint, saveDevice, saveRemote, setDeviceSetting} from "./store";
import {listUnsupported} from "./unsupported";
import {demoZ2m} from "./z2m-demo";
import {githubReleases} from "./z2m-releases";
import {type Updater, updater} from "./z2m-updater";

declare const __VERSION__: string;

/** Home Assistant's Ingress proxy, the only client the add-on answers (its documented address). */
const INGRESS_PROXY = "172.30.32.2";
/**
 * The image's health check (control4_studio/Dockerfile), asked every 30 s from inside the container. Answered "ok"
 * before the Ingress check and not logged: refused, it wrote a 403 line in the add-on's log every 30 s.
 */
const HEALTH_PATH = "/healthz";
const LOOPBACK: ReadonlySet<string> = new Set(["127.0.0.1", "::1"]);
const PORT = Number(process.env.PORT ?? 8099);
/** Entity domains the pickers never offer. */
const UNPICKABLE =
    /^(automation|update|event|sun|zone|person|device_tracker|conversation|tts|stt|todo|weather|image|camera|button|number|text|sensor|calendar|tag|wake_word|assist_satellite|ai_task)\./;

const here = path.dirname(fileURLToPath(import.meta.url));
const STATIC = path.join(here, "static");
const bundledBlueprint = fs.readFileSync(path.join(here, "c4_device.yaml"), "utf8");
const catalogue = readCatalogue(bundledBlueprint);
const catalogueJson = JSON.stringify({sections: catalogue.sections, inputs: Object.fromEntries(catalogue.inputs)});
const bundledRemote = fs.readFileSync(path.join(here, "c4_remote.yaml"), "utf8");
const remoteRules = readRemoteRules(bundledRemote);
const remoteCatalogueJson = JSON.stringify({
    sections: remoteRules.catalogue.sections,
    inputs: Object.fromEntries(remoteRules.catalogue.inputs),
    presets: remoteRules.presets,
    repeatKeys: remoteRules.repeatKeys,
    transportKeys: remoteRules.transportKeys,
    renamed: remoteRules.renamed,
});
const bundledAlert = fs.readFileSync(path.join(here, "c4_kp_led_notify.yaml"), "utf8");
const alertCatalogue = readCatalogue(bundledAlert);
const alertCatalogueJson = JSON.stringify({sections: alertCatalogue.sections, inputs: Object.fromEntries(alertCatalogue.inputs)});
/** Each blueprint Studio edits, as this release bundles it. */
const BUNDLED: Record<StudioBlueprint, string> = {c4_device: bundledBlueprint, c4_remote: bundledRemote, c4_kp_led_notify: bundledAlert};
/** The older remote blueprints, as this release bundles them: their defaults, for moving a remote to c4_remote. */
const OLDER_BUNDLED: Partial<Record<OlderRemoteBlueprint, string>> = Object.fromEntries(
    OLDER_REMOTE_BLUEPRINTS.flatMap((b) => {
        const file = path.join(here, "older", `${b}.yaml`);
        return fs.existsSync(file) ? [[b, fs.readFileSync(file, "utf8")]] : [];
    }),
);

const demo = process.argv.includes("--demo") || process.env.C4S_DEMO === "1";
const inAddon = !!process.env.SUPERVISOR_TOKEN;
const endpoint = demo ? undefined : endpointFromEnv(process.env);
const live: LiveStore | undefined = endpoint ? liveStore(endpoint) : undefined;
/**
 * A demo house that stands still at a time: nothing presses its buttons, and what it makes up (its runs, when each
 * device was last seen) is dated from then. tools/screenshots.mjs sets it, so two takes give the same pictures.
 */
const demoAt = demo && process.env.C4S_DEMO_AT ? Date.parse(process.env.C4S_DEMO_AT) : undefined;
if (Number.isNaN(demoAt)) throw new Error(`C4S_DEMO_AT is not a time: ${process.env.C4S_DEMO_AT}`);
const demoHouse =
    !live && demo ? demoStore(() => demoSnapshot(fixtures as Inputs[], demoAt), bundledBlueprint, bundledRemote, bundledAlert, demoAt) : undefined;
const store: Store | undefined = live ?? demoHouse;
/** The demo house's Zigbee2MQTT instances and control4-z2m releases (made up). */
const demoZigbee = demoHouse ? demoZ2m() : undefined;
/** The Zigbee2MQTT page: control4-z2m on each instance, and updates (the demo house has made-up instances). */
function makeUpdater(): Updater | undefined {
    if (live?.mqtt) return updater(live.mqtt, githubReleases());
    if (!demoHouse || !demoZigbee) return undefined;
    const house = demoHouse;
    const d = demoZigbee;
    const u = updater(d.mqtt, d.releases);
    // as in a house: once control4-z2m is put on an instance, its devices that had no Control4 events entity get one
    u.subscribe(() => {
        void u.overview().then((o) => {
            for (const s of o.job?.steps ?? []) if (s.state === "done") house.control4Updated(s.base);
        });
    });
    return u;
}
const z2m = makeUpdater();
/**
 * Test this device: Home Assistant's MQTT, or in the demo house its broker with the house's untested devices in front of
 * it, whose made-up model answers and presses its buttons when Studio listens (demo-test-device.ts).
 */
function makeTests() {
    if (live) return deviceTests({mqtt: live.mqtt, events: (fn) => live.subscribe(fn)});
    if (!demoHouse || !demoZigbee) return deviceTests({mqtt: undefined});
    const house = demoHouse;
    const untested = demoUntested(demoSnapshot(fixtures as Inputs[], demoAt));
    const mqtt = demoTestDevices(demoZigbee.mqtt, untested, (device, button, event) => house.pressed(device, button, event));
    return deviceTests({mqtt, events: (fn) => house.subscribe?.(fn) ?? (() => {}), cue: (ieee, button, gesture) => mqtt.cue(ieee, button, gesture)});
}
const tests = makeTests();
// the instances are heard of a moment after Studio starts listening: start now, so the first page finds them
z2m?.overview().catch(() => {});
/** What the Zigbee2MQTT page is told when Home Assistant gives Studio no MQTT. */
const NO_MQTT = "No MQTT through Home Assistant: is its MQTT integration set up?";
/** Home Assistant's blueprints, through the add-on's read-only homeassistant_config map (not there outside the add-on). */
const BLUEPRINTS = "/homeassistant/blueprints/automation";
const installedBlueprint: InstalledBlueprint =
    demoHouse?.installedBlueprint ??
    (async (p) => {
        const file = path.resolve(BLUEPRINTS, p);
        if (!file.startsWith(BLUEPRINTS + path.sep)) return undefined;
        try {
            return await fs.promises.readFile(file, "utf8");
        } catch {
            return undefined;
        }
    });
/** Each blueprint's earlier copies, the last 10: Studio's own, in /data (memory for the demo). */
const blueprintCopies: BlueprintBackups = !endpoint
    ? memoryBlueprintBackups()
    : fileBlueprintBackups(inAddon ? "/data/blueprint-backups" : path.resolve(here, "..", "..", ".data", "blueprint-backups"));
/** Where Home Assistant says an installed blueprint came from: this release's copy. */
const sourceUrl = (blueprint: StudioBlueprint) => `https://github.com/home-controls/control4-studio/blob/v${__VERSION__}/blueprints/${blueprint}.yaml`;
const backups: Backups = !endpoint ? memoryBackups() : fileBackups(inAddon ? "/data/backups" : path.resolve(here, "..", "..", ".data", "backups"));
/** Each device's finish and engravings: Studio's own, in /data (memory for the demo). */
const looks: Appearances = !endpoint
    ? memoryAppearances(demo ? DEMO_LOOKS : {})
    : fileAppearances(inAddon ? "/data/appearance.json" : path.resolve(here, "..", "..", ".data", "appearance.json"));

const TYPES: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".json": "application/json",
};

/** Where Home Assistant has one of Studio's blueprints (or would put it), and its text there when it can be read. */
async function blueprintAt(house: Store, name: StudioBlueprint): Promise<{at: string; installed: string | undefined}> {
    const snap = await house.snapshot();
    const devicePath = (await house.blueprintPath(snap)) ?? "control4-z2m/c4_device.yaml";
    // a c4_remote or c4_kp_led_notify not installed yet goes beside c4_device
    const at = name === "c4_device" ? devicePath : ((await house.blueprintPath(snap, name)) ?? path.posix.join(path.posix.dirname(devicePath), `${name}.yaml`));
    return {at, installed: await installedBlueprint(at)};
}

/** A blueprint as an install or a put-back finds it (blueprint-backups.ts). */
const installing = (blueprint: StudioBlueprint, at: string, replaced: string | undefined): Installing => ({
    blueprint,
    path: at,
    replaced,
    read: installedBlueprint,
});

/** How long api/report waits for Home Assistant or Zigbee2MQTT before it answers without them. */
const REPORT_WAIT = 5_000;

/** api/report (report.ts). What can't be read in time is left out, so a report can be made when Home Assistant is the problem. */
async function report(): Promise<ServerReport> {
    const inTime = <T>(p: Promise<T>) =>
        Promise.race([p, new Promise<undefined>((done) => setTimeout(() => done(undefined), REPORT_WAIT).unref())]).catch(() => undefined);
    const [snap, overview] = await Promise.all([store && inTime(store.snapshot()), z2m && inTime(z2m.overview())]);
    return serverReport({
        studio: __VERSION__,
        mode: store?.mode ?? "none",
        homeAssistant: store?.haVersion?.(),
        snap,
        zigbee2mqtt: overview,
        log: serverLog.lines(),
    });
}

/** Server-sent events: what the live store says, until the page goes away; a comment every 25 s keeps proxies open. */
function events(req: http.IncomingMessage, res: http.ServerResponse) {
    res.writeHead(200, {"Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive", "X-Accel-Buffering": "no"});
    res.write(": live\n\n");
    const off = store?.subscribe?.((e) => res.write(`data: ${JSON.stringify(e)}\n\n`));
    const offZ2m = z2m?.subscribe(() => res.write(`data: ${JSON.stringify({kind: "z2m"})}\n\n`));
    const beat = setInterval(() => res.write(": beat\n\n"), 25_000);
    req.on("close", () => {
        off?.();
        offZ2m?.();
        clearInterval(beat);
    });
}

async function api(method: string, route: string, req: http.IncomingMessage, res: http.ServerResponse) {
    if (method === "GET" && route === "meta")
        return send(req, res, 200, {version: __VERSION__, mode: store?.mode ?? "none", readOnly: false, configured: !!store});
    if (method === "GET" && route === "catalogue") return send(req, res, 200, catalogueJson);
    if (method === "GET" && route === "remote-catalogue") return send(req, res, 200, remoteCatalogueJson);
    if (method === "GET" && route === "alert-catalogue") return send(req, res, 200, alertCatalogueJson);
    if (method === "GET" && route === "report") return send(req, res, 200, await report());
    if (!store) return send(req, res, 503, {error: "No Home Assistant: run inside the add-on, set HA_URL and HA_TOKEN, or start with --demo."});
    if (method === "GET" && route === "events") return events(req, res);

    // what changes something is answered only past its guard (routes.ts), by the name that gives it; past here, anything
    // without a name is a GET
    const post = postRoute(route, method, req.headers);
    if (post && post.name === undefined) return send(req, res, post.status, {error: post.error});
    /** The device or remote the route names. */
    const of = post?.of[0] ?? "";

    if (post?.name === "install") {
        // api/blueprint/install is c4_device's (as the page has always asked for it)
        const name: StudioBlueprint = (post.of[0] as StudioBlueprint | undefined) ?? "c4_device";
        const {at, installed} = await blueprintAt(store, name);
        // the replaced blueprint is kept, so it can be put back
        const r = await installCopy(store, blueprintCopies, installing(name, at, installed), BUNDLED[name], sourceUrl(name));
        if (!r.ok) return send(req, res, r.status, {error: r.error});
        return send(req, res, 200, compareBlueprints(at, await installedBlueprint(at), BUNDLED[name], __VERSION__));
    }

    if (post?.name === "putBack") {
        const name = post.of[0] as StudioBlueprint;
        const body = (await readBody(req)) as {at?: unknown} | null;
        const {at, installed} = await blueprintAt(store, name);
        const r = await putBack(store, blueprintCopies, installing(name, at, installed), body?.at);
        if (!r.ok) return send(req, res, r.status, {error: r.error});
        return send(req, res, 200, compareBlueprints(at, await installedBlueprint(at), BUNDLED[name], __VERSION__));
    }

    if (post?.name === "z2mUpdate") {
        if (!z2m) return send(req, res, 501, {error: NO_MQTT});
        const body = (await readBody(req)) as {tag?: unknown; bases?: unknown};
        const offered = (await z2m.overview()).releases;
        if (typeof body.tag !== "string" || !offered.some((r) => r.tag === body.tag))
            return send(req, res, 400, {error: "That is not a control4-z2m release on offer."});
        const bases = body.bases;
        if (!Array.isArray(bases) || !bases.every((b): b is string => typeof b === "string" && /^[\w./-]{1,100}$/.test(b)))
            return send(req, res, 400, {error: "Name the Zigbee2MQTT instances by their base topics."});
        try {
            return send(req, res, 202, {job: z2m.run(body.tag, bases)});
        } catch (e) {
            return send(req, res, 409, {error: (e as Error).message});
        }
    }

    if (post?.name === "keycaps") {
        const body = (await readBody(req)) as {layout?: unknown};
        const positions = parsePositions(body.layout);
        if (!positions || !capsOf(positions, "fitted")) return send(req, res, 400, {error: "That is not a layout the keypad's button kit makes."});
        const d = listDevices(await store.snapshot()).find((x) => x.id === of);
        if (!d || !HAS_KEYCAPS.has(d.model) || !d.ieee) return send(req, res, 404, {error: "No such configurable keypad."});
        if (!store.setDeviceOptions) return send(req, res, 501, {error: "This server can't set Zigbee2MQTT options."});
        await store.setDeviceOptions(d.ieee, {button_layout: layoutText(positions), button_numbering: "fitted"});
        return send(req, res, 200, {ok: true});
    }

    if (post?.name === "appearance") {
        const body = await readBody(req);
        if (!listDevices(await store.snapshot()).some((x) => x.id === of)) return send(req, res, 404, {error: "No such Control4 device."});
        return send(req, res, 200, {appearance: looks.set(of, body)});
    }

    if (post?.name === "save") {
        const result = await saveDevice(store, catalogue, of, await readBody(req), backups);
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }

    if (post?.name === "alert") {
        const body = await readBody(req);
        const alert = post.of[1];
        const result = alert
            ? await removeAlert(store, alertCatalogue, of, decoded(alert), body, backups)
            : await saveAlert(store, alertCatalogue, of, body, backups);
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }

    if (post?.name === "setting") {
        const result = await setDeviceSetting(store, catalogue, of, await readBody(req));
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }

    if (post?.name === "remoteSave") {
        const result = await saveRemote(store, remoteRules, of, await readBody(req), backups);
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }

    if (post?.name === "studioImport") {
        // the file is read whole before anything else: one that is too large changes nothing
        const body = await readBody(req, IMPORT_MAX_BYTES);
        const r = importFile({snap: await store.snapshot(), looks, backups, alertCatalogue}, body);
        return r.ok ? send(req, res, 200, r) : send(req, res, r.status, {error: r.error});
    }
    if (post?.name === "testAsk") {
        const r = await tests.ask(await store.snapshot(), of, await readBody(req));
        return r.ok ? send(req, res, 200, r.value) : send(req, res, r.status, {error: r.error});
    }

    if (post?.name === "testListen") {
        const r = await tests.listen(await store.snapshot(), of, await readBody(req));
        return r.ok ? send(req, res, 200, r.value) : send(req, res, r.status, {error: r.error});
    }
    // every POST route has its answer above: a new one in routes.ts doesn't compile until it has one here
    post satisfies undefined;

    // api/blueprint is c4_device's (as the page has always asked for it); api/blueprints/<name> is any of the three
    const bp = /^(?:blueprint|blueprints\/(c4_device|c4_remote|c4_kp_led_notify))$/.exec(route);
    if (bp) {
        const name: StudioBlueprint = (bp[1] as StudioBlueprint | undefined) ?? "c4_device";
        const {at, installed} = await blueprintAt(store, name);
        return send(req, res, 200, compareBlueprints(at, installed, BUNDLED[name], __VERSION__));
    }
    const copies = /^blueprints\/(c4_device|c4_remote|c4_kp_led_notify)\/backups$/.exec(route);
    if (copies) {
        const name = copies[1] as StudioBlueprint;
        const {at, installed} = await blueprintAt(store, name);
        return send(req, res, 200, {path: at, backups: await copiesOf(blueprintCopies, name, installed, BUNDLED[name])});
    }
    if (route === "z2m") return z2m ? send(req, res, 200, await z2m.overview()) : send(req, res, 501, {error: NO_MQTT});
    if (route === "getting-started") {
        const house = await store.snapshot();
        const checks = await Promise.all(
            STUDIO_BLUEPRINTS.map(async (name) => {
                const {at, installed} = await blueprintAt(store, name);
                const known = (await store.blueprintPath(house, name)) !== undefined;
                return [name, startBlueprint(compareBlueprints(at, installed, BUNDLED[name], __VERSION__), known)] as const;
            }),
        );
        const blueprints = Object.fromEntries(checks) as Record<StudioBlueprint, ReturnType<typeof startBlueprint>>;
        return send(req, res, 200, gettingStarted(startFacts(house, z2m ? await z2m.overview() : undefined, blueprints)));
    }

    const snap = await store.snapshot();
    if (route === "export") {
        const file = exportFile({snap, looks, backups, alertCatalogue}, __VERSION__);
        return sendFile(req, res, exportName(file), file);
    }
    if (route === "devices")
        return send(req, res, 200, {
            devices: listDevices(snap),
            previews: devicePreviews(snap, catalogue, looks.all(), alertCatalogue),
            unsupported: listUnsupported(snap),
        });
    if (route === "entities") {
        const entities = Object.entries(snap.states)
            .filter(([e]) => !UNPICKABLE.test(e))
            .map(([e, s]) => ({
                entity_id: e,
                name: String(s.attributes?.friendly_name ?? e),
                state: s.state,
                brightness: s.attributes?.brightness,
                ...(e.startsWith("media_player.") ? {supported_features: s.attributes?.supported_features} : {}),
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
        return send(req, res, 200, {entities});
    }
    const testing = /^devices\/([0-9a-f]{32})\/test$/.exec(route);
    if (testing) {
        const overview = z2m ? await z2m.overview().catch(() => undefined) : undefined;
        const r = await tests.who(snap, testing[1], {studio: __VERSION__, homeAssistant: store.haVersion?.(), overview});
        return r.ok ? send(req, res, 200, r.value) : send(req, res, r.status, {error: r.error});
    }
    const ran = /^devices\/([0-9a-f]{32})\/runs$/.exec(route);
    if (ran) {
        const result = await recentRuns(store, snap, ran[1]);
        if (!result.ok) return send(req, res, result.status, {error: result.error});
        return send(req, res, 200, {automation: result.automation, runs: result.runs, kept: result.kept});
    }
    const detail = /^devices\/([0-9a-f]{32})(\/backups)?$/.exec(route);
    if (detail) {
        const device = deviceDetail(snap, detail[1], catalogue, looks.get(detail[1]));
        demoHouse?.noteOpened(detail[1]);
        if (!device) return send(req, res, 404, {error: "No such Control4 device."});
        const id = device.automation?.id;
        if (detail[2]) return send(req, res, 200, {backups: id ? backups.list(id).map((b) => ({at: b.at, inputs: b.config.use_blueprint?.input ?? {}})) : []});
        // the hash of the config held in memory (kept current from automation_reloaded); a save reads HA's again
        const hashOf = async (automation: string) => configHash(store.heldConfig?.(automation) ?? (await store.storedConfig(automation)));
        const alerts = await Promise.all(alertsOf(snap, device.id, alertCatalogue).map(async (a) => ({...a, baseHash: await hashOf(a.id)})));
        return send(req, res, 200, {device, baseHash: id ? await hashOf(id) : configHash(undefined), alerts});
    }
    if (route === "remotes") return send(req, res, 200, {remotes: listRemotes(snap), previews: remotePreviews(snap, remoteRules)});
    const moving = /^remotes\/([0-9a-f]{32})\/move$/.exec(route);
    if (moving) {
        const defaults = await olderDefaults(olderAutomationsOf(snap, moving[1]), installedBlueprint, OLDER_BUNDLED);
        const r = movePlan(snap, moving[1], remoteRules, defaults);
        return r.ok ? send(req, res, 200, r.plan) : send(req, res, r.status, {error: r.error});
    }
    const remote = /^remotes\/([0-9a-f]{32})(\/backups)?$/.exec(route);
    if (remote) {
        const detail = remoteDetail(snap, remote[1], remoteRules);
        demoHouse?.noteOpened(remote[1]);
        if (!detail) return send(req, res, 404, {error: "No such Control4 remote."});
        const id = detail.automation?.id;
        if (remote[2]) return send(req, res, 200, {backups: id ? backups.list(id).map((b) => ({at: b.at, inputs: b.config.use_blueprint?.input ?? {}})) : []});
        const stored = id ? (store.heldConfig?.(id) ?? (await store.storedConfig(id))) : undefined;
        return send(req, res, 200, {remote: detail, baseHash: configHash(stored)});
    }
    send(req, res, 404, {error: "No such API."});
}

/** Static files, read once and kept (they never change while the add-on runs). */
const files = new Map<string, Buffer>();
function serveStatic(req: http.IncomingMessage, urlPath: string, res: http.ServerResponse) {
    const rel = urlPath === "/" ? "index.html" : decoded(urlPath).replace(/^\/+/, "");
    const file = path.resolve(STATIC, rel);
    if (!file.startsWith(STATIC + path.sep)) return refuse(req, res, 404, "Not found");
    let body = files.get(file);
    if (!body) {
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return refuse(req, res, 404, "Not found");
        body = fs.readFileSync(file);
        files.set(file, body);
    }
    sendBody(
        req,
        res,
        200,
        TYPES[path.extname(file)] ?? "application/octet-stream",
        body,
        rel === "index.html" ? "no-cache" : "public, max-age=31536000, immutable",
    );
}

const server = http.createServer((req, res) => {
    const remote = (req.socket.remoteAddress ?? "").replace(/^::ffff:/, "");
    if (req.url === HEALTH_PATH && LOOPBACK.has(remote)) return sendBody(req, res, 200, "text/plain", "ok\n", "no-store");
    if (inAddon && remote !== INGRESS_PROXY) return refuse(req, res, 403, "Open Control4 Studio from Home Assistant's sidebar.");
    // whatever is thrown, by a route or by an address that can't be read, is answered and logged (answers.ts)
    try {
        const url = new URL(req.url ?? "/", "http://localhost");
        const m = /^\/api\/(.+)$/.exec(url.pathname);
        if (m) {
            api(req.method ?? "GET", m[1], req, res).catch((e: unknown) => sendThrown(req, res, e));
            return;
        }
        if (req.method !== "GET") return refuse(req, res, 405, "GET only");
        serveStatic(req, url.pathname, res);
    } catch (e) {
        sendThrown(req, res, e);
    }
});

server.listen(PORT, inAddon ? "0.0.0.0" : "127.0.0.1", () => {
    console.log(`Control4 Studio ${__VERSION__}: ${store?.mode ?? "no Home Assistant"} on port ${PORT}`);
});
