/**
 * The add-on's server: the web page (static/) and a read-only JSON API over Home Assistant (ha.ts) or the demo house
 * (demo.ts). Inside the add-on it answers only Home Assistant's Ingress proxy; elsewhere only this machine.
 *
 *   node server.mjs            live: the Supervisor's API inside the add-on, else HA_URL + HA_TOKEN
 *   node server.mjs --demo     the demo house, no Home Assistant
 *
 * GET api/meta, api/catalogue, api/devices, api/devices/<id>.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {fileURLToPath} from "node:url";

import fixtures from "../../test/fixtures/c4-device-automations.json";
import {readCatalogue} from "../model/catalogue";
import type {Inputs} from "../model/device-config";
import {demoSnapshot} from "./demo";
import {endpointFromEnv, readSnapshot} from "./ha";
import {deviceDetail, type HaSnapshot, listDevices} from "./inventory";

declare const __VERSION__: string;

/** Home Assistant's Ingress proxy, the only client the add-on answers (its documented address). */
const INGRESS_PROXY = "172.30.32.2";
/** How long a snapshot is reused before Home Assistant is read again. */
const SNAPSHOT_TTL = 10_000;
const PORT = Number(process.env.PORT ?? 8099);

const here = path.dirname(fileURLToPath(import.meta.url));
const STATIC = path.join(here, "static");
const blueprintText = fs.readFileSync(path.join(here, "c4_device.yaml"), "utf8");
const blueprintSource = JSON.parse(fs.readFileSync(path.join(here, "c4_device.source.json"), "utf8"));
const catalogue = readCatalogue(blueprintText);

const demo = process.argv.includes("--demo") || process.env.C4S_DEMO === "1";
const endpoint = demo ? undefined : endpointFromEnv(process.env);
const inAddon = !!process.env.SUPERVISOR_TOKEN;

let cached: {at: number; snap: Promise<HaSnapshot>} | undefined;
function snapshot(): Promise<HaSnapshot> {
    if (!endpoint) return Promise.resolve(demoSnapshot(fixtures as Inputs[]));
    if (!cached || Date.now() - cached.at > SNAPSHOT_TTL) {
        const snap = readSnapshot(endpoint);
        cached = {at: Date.now(), snap};
        snap.catch(() => (cached = undefined));
    }
    return cached.snap;
}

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

async function api(route: string, res: http.ServerResponse) {
    if (route === "meta")
        return send(res, 200, {
            version: __VERSION__,
            mode: endpoint ? "live" : "demo",
            blueprint: blueprintSource,
            readOnly: true,
            configured: !!endpoint || demo,
        });
    if (route === "catalogue") return send(res, 200, {sections: catalogue.sections, inputs: Object.fromEntries(catalogue.inputs)});
    if (!endpoint && !demo) return send(res, 503, {error: "No Home Assistant: run inside the add-on, set HA_URL and HA_TOKEN, or start with --demo."});
    const snap = await snapshot();
    if (route === "devices") return send(res, 200, {devices: listDevices(snap)});
    const m = /^devices\/([0-9a-f]{32})$/.exec(route);
    if (m) {
        const device = deviceDetail(snap, m[1], catalogue);
        return device ? send(res, 200, {device}) : send(res, 404, {error: "No such Control4 device."});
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
    if (req.method !== "GET") {
        res.writeHead(405, {"Content-Type": "text/plain"});
        return res.end("Read-only");
    }
    const url = new URL(req.url ?? "/", "http://localhost");
    const m = /^\/api\/(.+)$/.exec(url.pathname);
    if (m) {
        api(m[1], res).catch((e: Error) => send(res, 502, {error: e.message}));
        return;
    }
    serveStatic(url.pathname, res);
});

server.listen(PORT, inAddon ? "0.0.0.0" : "127.0.0.1", () => {
    console.log(`Control4 Studio ${__VERSION__}: ${endpoint ? "live" : demo ? "demo" : "no Home Assistant"} on port ${PORT}`);
});
