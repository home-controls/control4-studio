/**
 * The add-on's server: the web page (static/) and a JSON API over Home Assistant or the demo house (store.ts). Inside
 * the add-on it answers only Home Assistant's Ingress proxy; elsewhere only this machine.
 *
 *   node server.mjs            live: the Supervisor's API inside the add-on, else HA_URL + HA_TOKEN
 *   node server.mjs --demo     the demo house, in memory: saves change it until the server stops
 *
 * GET api/meta, api/catalogue, api/devices, api/devices/<id>, api/devices/<id>/backups, api/entities.
 * POST api/devices/<id>/save, with the X-C4S header (a form on another site cannot send one).
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {fileURLToPath} from "node:url";

import fixtures from "../../test/fixtures/c4-device-automations.json";
import {readCatalogue} from "../model/catalogue";
import type {Inputs} from "../model/device-config";
import {type Backups, fileBackups, memoryBackups} from "./backups";
import {demoSnapshot} from "./demo";
import {endpointFromEnv} from "./ha";
import {deviceDetail, listDevices} from "./inventory";
import {configHash} from "./save";
import {demoStore, haStore, type Store, saveDevice} from "./store";

declare const __VERSION__: string;

/** Home Assistant's Ingress proxy, the only client the add-on answers (its documented address). */
const INGRESS_PROXY = "172.30.32.2";
const PORT = Number(process.env.PORT ?? 8099);
/** The largest request body the server reads: a device's set-up is a few kilobytes. */
const MAX_BODY = 1_000_000;

const here = path.dirname(fileURLToPath(import.meta.url));
const STATIC = path.join(here, "static");
const blueprintSource = JSON.parse(fs.readFileSync(path.join(here, "c4_device.source.json"), "utf8"));
const catalogue = readCatalogue(fs.readFileSync(path.join(here, "c4_device.yaml"), "utf8"));

const demo = process.argv.includes("--demo") || process.env.C4S_DEMO === "1";
const inAddon = !!process.env.SUPERVISOR_TOKEN;
const endpoint = demo ? undefined : endpointFromEnv(process.env);
const store: Store | undefined = endpoint ? haStore(endpoint) : demo ? demoStore(() => demoSnapshot(fixtures as Inputs[])) : undefined;
const backups: Backups = !endpoint ? memoryBackups() : fileBackups(inAddon ? "/data/backups" : path.resolve(here, "..", "..", ".data", "backups"));

const TYPES: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".json": "application/json",
};

function send(res: http.ServerResponse, status: number, body: unknown) {
    res.writeHead(status, {"Content-Type": "application/json", "Cache-Control": "no-store"});
    res.end(JSON.stringify(body));
}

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

async function api(method: string, route: string, req: http.IncomingMessage, res: http.ServerResponse) {
    if (method === "GET" && route === "meta")
        return send(res, 200, {version: __VERSION__, mode: store?.mode ?? "none", blueprint: blueprintSource, readOnly: false, configured: !!store});
    if (method === "GET" && route === "catalogue") return send(res, 200, {sections: catalogue.sections, inputs: Object.fromEntries(catalogue.inputs)});
    if (!store) return send(res, 503, {error: "No Home Assistant: run inside the add-on, set HA_URL and HA_TOKEN, or start with --demo."});

    const save = /^devices\/([0-9a-f]{32})\/save$/.exec(route);
    if (save) {
        if (method !== "POST") return send(res, 405, {error: "POST only."});
        if (req.headers["x-c4s"] !== "1") return send(res, 403, {error: "Save from Control4 Studio's page."});
        const result = await saveDevice(store, catalogue, save[1], await readBody(req), backups);
        return result.ok ? send(res, 200, result) : send(res, result.status, {error: result.error});
    }
    if (method !== "GET") return send(res, 405, {error: "GET only."});

    const snap = await store.snapshot();
    if (route === "devices") return send(res, 200, {devices: listDevices(snap)});
    if (route === "entities") {
        const entities = Object.entries(snap.states)
            .filter(([e]) => !/^(automation|update|event|sun|zone|person|device_tracker|conversation|tts|stt|todo|weather)\./.test(e))
            .map(([e, s]) => ({entity_id: e, name: String(s.attributes?.friendly_name ?? e), state: s.state, brightness: s.attributes?.brightness}))
            .sort((a, b) => a.name.localeCompare(b.name));
        return send(res, 200, {entities});
    }
    const detail = /^devices\/([0-9a-f]{32})(\/backups)?$/.exec(route);
    if (detail) {
        const device = deviceDetail(snap, detail[1], catalogue);
        if (!device) return send(res, 404, {error: "No such Control4 device."});
        const id = device.automation?.id;
        if (detail[2]) return send(res, 200, {backups: id ? backups.list(id).map((b) => ({at: b.at, inputs: b.config.use_blueprint?.input ?? {}})) : []});
        const stored = id ? await store.storedConfig(id) : undefined;
        return send(res, 200, {device, baseHash: configHash(stored)});
    }
    send(res, 404, {error: "No such API."});
}

function serveStatic(urlPath: string, res: http.ServerResponse) {
    const rel = urlPath === "/" ? "index.html" : decodeURIComponent(urlPath).replace(/^\/+/, "");
    const file = path.resolve(STATIC, rel);
    if (!file.startsWith(STATIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404, {"Content-Type": "text/plain"});
        return res.end("Not found");
    }
    res.writeHead(200, {
        "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
        "Cache-Control": rel === "index.html" ? "no-cache" : "public, max-age=31536000, immutable",
    });
    fs.createReadStream(file).pipe(res);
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
        api(req.method ?? "GET", m[1], req, res).catch((e: Error) => send(res, 502, {error: e.message}));
        return;
    }
    if (req.method !== "GET") {
        res.writeHead(405, {"Content-Type": "text/plain"});
        return res.end("GET only");
    }
    serveStatic(url.pathname, res);
});

server.listen(PORT, inAddon ? "0.0.0.0" : "127.0.0.1", () => {
    console.log(`Control4 Studio ${__VERSION__}: ${store?.mode ?? "no Home Assistant"} on port ${PORT}`);
});
