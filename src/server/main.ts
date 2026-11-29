/**
 * The add-on's server: the web page (static/) and a JSON API over Home Assistant (live.ts: one connection, everything
 * in memory) or the demo house (store.ts). Inside the add-on it answers only Home Assistant's Ingress proxy; elsewhere
 * only this machine. Responses are gzipped when the browser takes it.
 *
 *   node server.mjs            live: the Supervisor's API inside the add-on, else HA_URL + HA_TOKEN
 *   node server.mjs --demo     the demo house, in memory: saves change it until the server stops
 *
 * GET api/meta, api/catalogue, api/devices, api/devices/<id>, api/devices/<id>/backups, api/entities.
 * GET api/remote-catalogue, api/remotes, api/remotes/<id>, api/remotes/<id>/backups: the SR250 and SR260 remotes and
 *     their c4_remote automations. GET api/remotes/<id>/move: a remote's older automations as one c4_remote set-up (a
 *     save with turnOff then turns them off).
 * GET api/events: server-sent events, state changes, "the list changed", button and key presses (live only).
 * GET api/z2m: the Zigbee2MQTT instances, the control4-z2m release each runs, the releases on offer, the last update.
 * GET api/blueprint (c4_device), api/blueprints/c4_remote, api/blueprints/c4_kp_led_notify: Home Assistant's copy
 *     against Studio's.
 * GET api/alert-catalogue: c4_kp_led_notify's inputs, for the LED alerts on a device's page (api/devices/<id> lists them).
 * POST api/devices/<id>/save, api/remotes/<id>/save, api/blueprint/install, api/blueprints/<name>/install,
 *     api/z2m/update, with the X-C4S header (a form on another site cannot send one).
 * POST api/devices/<id>/alerts/save (a new LED alert or an edit), api/devices/<id>/alerts/<alert id>/remove.
 * POST api/devices/<id>/appearance: a device's finish and keycap engravings, kept by Studio (never in Home Assistant).
 * POST api/devices/<id>/setting: one of a device's own settings ({entity, value}), set in Home Assistant at once; it
 *     answers the state the device reported, and whether that is the value set.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {gzipSync} from "node:zlib";

import fixtures from "../../test/fixtures/c4-device-automations.json";
import {readCatalogue} from "../model/catalogue";
import type {Inputs} from "../model/device-config";
import {capsOf, layoutText, parsePositions} from "../model/keycaps";
import {readRemoteRules} from "../model/remote-config";
import {OLDER_REMOTE_BLUEPRINTS, type OlderRemoteBlueprint} from "../model/remote-migration";
import {type Appearances, fileAppearances, memoryAppearances} from "./appearance";
import {type Backups, fileBackups, memoryBackups} from "./backups";
import {compareBlueprints} from "./blueprint-check";
import {DEMO_LOOKS, demoSnapshot} from "./demo";
import {endpointFromEnv} from "./ha";
import {deviceDetail, devicePreviews, listDevices} from "./inventory";
import {alertsOf, removeAlert, saveAlert} from "./led-alerts";
import {type LiveStore, liveStore} from "./live";
import {movePlan, olderAutomationsOf, olderDefaults} from "./remote-move";
import {listRemotes, remoteDetail, remotePreviews} from "./remotes";
import {configHash} from "./save";
import {demoStore, type InstalledBlueprint, type Store, type StudioBlueprint, saveDevice, saveRemote, setDeviceSetting} from "./store";
import {demoZ2m} from "./z2m-demo";
import {githubReleases} from "./z2m-releases";
import {type Updater, updater} from "./z2m-updater";

declare const __VERSION__: string;

/** Home Assistant's Ingress proxy, the only client the add-on answers (its documented address). */
const INGRESS_PROXY = "172.30.32.2";
const PORT = Number(process.env.PORT ?? 8099);
/** The largest request body the server reads: a device's set-up is a few kilobytes. */
const MAX_BODY = 1_000_000;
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
const demoHouse = !live && demo ? demoStore(() => demoSnapshot(fixtures as Inputs[]), bundledBlueprint, bundledRemote, bundledAlert) : undefined;
const store: Store | undefined = live ?? demoHouse;
/** The Zigbee2MQTT page: control4-z2m on each instance, and updates (the demo house has made-up instances). */
function makeUpdater(): Updater | undefined {
    if (live?.mqtt) return updater(live.mqtt, githubReleases());
    if (!demoHouse) return undefined;
    const d = demoZ2m();
    return updater(d.mqtt, d.releases);
}
const z2m = makeUpdater();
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
const blueprintBackups = inAddon ? "/data/blueprint-backups" : path.resolve(here, "..", "..", ".data", "blueprint-backups");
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

const takesGzip = (req: http.IncomingMessage) => /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));

/** Sends a body, gzipped when it is worth it and the browser takes it. */
function sendBody(req: http.IncomingMessage, res: http.ServerResponse, status: number, type: string, body: Buffer | string, cache: string) {
    const raw = typeof body === "string" ? Buffer.from(body) : body;
    const gz = raw.length > 1024 && takesGzip(req) && !type.startsWith("image/png") && !type.startsWith("font/");
    res.writeHead(status, {"Content-Type": type, "Cache-Control": cache, Vary: "Accept-Encoding", ...(gz ? {"Content-Encoding": "gzip"} : {})});
    res.end(gz ? gzipSync(raw) : raw);
}

const send = (req: http.IncomingMessage, res: http.ServerResponse, status: number, body: unknown) =>
    sendBody(req, res, status, "application/json", typeof body === "string" ? body : JSON.stringify(body), "no-store");

function readBody(req: http.IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => {
            size += c.length;
            if (size > MAX_BODY) {
                reject(new Error("request too large"));
                req.destroy();
            } else chunks.push(c);
        });
        req.on("end", () => {
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            } catch {
                reject(new Error("request is not JSON"));
            }
        });
        req.on("error", reject);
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
    if (!store) return send(req, res, 503, {error: "No Home Assistant: run inside the add-on, set HA_URL and HA_TOKEN, or start with --demo."});
    if (method === "GET" && route === "events") return events(req, res);

    // api/blueprint is c4_device's (as the page has always asked for it); api/blueprints/<name> is either
    const bp = /^(?:blueprint|blueprints\/(c4_device|c4_remote|c4_kp_led_notify))(\/install)?$/.exec(route);
    if (bp) {
        const name: StudioBlueprint = (bp[1] as StudioBlueprint | undefined) ?? "c4_device";
        const install = !!bp[2];
        const snap = await store.snapshot();
        const devicePath = (await store.blueprintPath(snap)) ?? "control4-z2m/c4_device.yaml";
        // a c4_remote or c4_kp_led_notify not installed yet goes beside c4_device
        const at =
            name === "c4_device" ? devicePath : ((await store.blueprintPath(snap, name)) ?? path.posix.join(path.posix.dirname(devicePath), `${name}.yaml`));
        const installed = await installedBlueprint(at);
        if (method === "GET" && !install) return send(req, res, 200, compareBlueprints(at, installed, BUNDLED[name], __VERSION__));
        if (method !== "POST" || !install) return send(req, res, 405, {error: "Not that way."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Install from Control4 Studio's page."});
        if (!store.installBlueprint) return send(req, res, 501, {error: "This server can't install blueprints."});
        // the replaced blueprint is kept, so it can be put back by hand
        if (installed !== undefined && !demoHouse) {
            fs.mkdirSync(blueprintBackups, {recursive: true});
            fs.writeFileSync(path.join(blueprintBackups, `${new Date().toISOString().replace(/[:.]/g, "-")}-${path.basename(at)}`), installed);
        }
        await store.installBlueprint(at, BUNDLED[name], sourceUrl(name));
        return send(req, res, 200, compareBlueprints(at, await installedBlueprint(at), BUNDLED[name], __VERSION__));
    }

    if (route === "z2m" || route === "z2m/update") {
        if (!z2m) return send(req, res, 501, {error: "No MQTT through Home Assistant: is its MQTT integration set up?"});
        if (method === "GET" && route === "z2m") return send(req, res, 200, await z2m.overview());
        if (method !== "POST" || route !== "z2m/update") return send(req, res, 405, {error: "Not that way."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Update from Control4 Studio's page."});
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

    const keycaps = /^devices\/([0-9a-f]{32})\/keycaps$/.exec(route);
    if (keycaps) {
        if (method !== "POST") return send(req, res, 405, {error: "POST only."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Set keycaps from Control4 Studio's page."});
        const body = (await readBody(req)) as {layout?: unknown};
        const positions = parsePositions(body.layout);
        if (!positions || !capsOf(positions, "fitted")) return send(req, res, 400, {error: "That is not a layout a KC120277's kit makes."});
        const d = listDevices(await store.snapshot()).find((x) => x.id === keycaps[1]);
        if (!d || d.model !== "C4-KC120277" || !d.ieee) return send(req, res, 404, {error: "No such configurable keypad."});
        if (!store.setDeviceOptions) return send(req, res, 501, {error: "This server can't set Zigbee2MQTT options."});
        await store.setDeviceOptions(d.ieee, {button_layout: layoutText(positions), button_numbering: "fitted"});
        return send(req, res, 200, {ok: true});
    }

    const look = /^devices\/([0-9a-f]{32})\/appearance$/.exec(route);
    if (look) {
        if (method !== "POST") return send(req, res, 405, {error: "POST only."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Change a device's look from Control4 Studio's page."});
        const body = await readBody(req);
        if (!listDevices(await store.snapshot()).some((x) => x.id === look[1])) return send(req, res, 404, {error: "No such Control4 device."});
        return send(req, res, 200, {appearance: looks.set(look[1], body)});
    }

    const save = /^devices\/([0-9a-f]{32})\/save$/.exec(route);
    if (save) {
        if (method !== "POST") return send(req, res, 405, {error: "POST only."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Save from Control4 Studio's page."});
        const result = await saveDevice(store, catalogue, save[1], await readBody(req), backups);
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }

    const alert = /^devices\/([0-9a-f]{32})\/alerts\/(?:save|([^/]+)\/remove)$/.exec(route);
    if (alert) {
        if (method !== "POST") return send(req, res, 405, {error: "POST only."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Change LED alerts from Control4 Studio's page."});
        const body = await readBody(req);
        const result = alert[2]
            ? await removeAlert(store, alertCatalogue, alert[1], decodeURIComponent(alert[2]), body, backups)
            : await saveAlert(store, alertCatalogue, alert[1], body, backups);
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }

    const setting = /^devices\/([0-9a-f]{32})\/setting$/.exec(route);
    if (setting) {
        if (method !== "POST") return send(req, res, 405, {error: "POST only."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Change a device's settings from Control4 Studio's page."});
        const result = await setDeviceSetting(store, catalogue, setting[1], await readBody(req));
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }

    const saveR = /^remotes\/([0-9a-f]{32})\/save$/.exec(route);
    if (saveR) {
        if (method !== "POST") return send(req, res, 405, {error: "POST only."});
        if (req.headers["x-c4s"] !== "1") return send(req, res, 403, {error: "Save from Control4 Studio's page."});
        const result = await saveRemote(store, remoteRules, saveR[1], await readBody(req), backups);
        return result.ok ? send(req, res, 200, result) : send(req, res, result.status, {error: result.error});
    }
    if (method !== "GET") return send(req, res, 405, {error: "GET only."});

    const snap = await store.snapshot();
    if (route === "devices") return send(req, res, 200, {devices: listDevices(snap), previews: devicePreviews(snap, catalogue, looks.all())});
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
    const rel = urlPath === "/" ? "index.html" : decodeURIComponent(urlPath).replace(/^\/+/, "");
    const file = path.resolve(STATIC, rel);
    if (!file.startsWith(STATIC + path.sep)) return sendBody(req, res, 404, "text/plain", "Not found", "no-store");
    let body = files.get(file);
    if (!body) {
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return sendBody(req, res, 404, "text/plain", "Not found", "no-store");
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
    if (inAddon && remote !== INGRESS_PROXY) {
        res.writeHead(403, {"Content-Type": "text/plain"});
        return res.end("Open Control4 Studio from Home Assistant's sidebar.");
    }
    const url = new URL(req.url ?? "/", "http://localhost");
    const m = /^\/api\/(.+)$/.exec(url.pathname);
    if (m) {
        api(req.method ?? "GET", m[1], req, res).catch((e: Error) => send(req, res, 502, {error: e.message}));
        return;
    }
    if (req.method !== "GET") {
        res.writeHead(405, {"Content-Type": "text/plain"});
        return res.end("GET only");
    }
    serveStatic(req, url.pathname, res);
});

server.listen(PORT, inAddon ? "0.0.0.0" : "127.0.0.1", () => {
    console.log(`Control4 Studio ${__VERSION__}: ${store?.mode ?? "no Home Assistant"} on port ${PORT}`);
});
