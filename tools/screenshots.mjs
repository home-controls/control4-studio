// The README's screenshots, from the demo house: `npm run screenshots` (it builds first). It starts its own demo
// server, drives a headless Chrome or Edge through the DevTools protocol, and writes the PNGs to docs/images/. Run it
// again after a change to the page, and commit the images with it.
//
//   node tools/screenshots.mjs [--only <name>...]
//
// The browser is $CHROME if set, else the first Chrome, Edge or Chromium found in the usual places.
import {spawn} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs", "images");
const SERVER_PORT = 8097;
const DEBUG_PORT = 9337;
const BASE = `http://127.0.0.1:${SERVER_PORT}/`;
const WIDTH = 1280;
const HEIGHT = 820;

/** The demo house's device ids are its device numbers, in hex. */
const device = (n) => n.toString(16).padStart(32, "0");
/** The black configurable keypad with engravings: the device page and the day/night drawings. */
const KEYPAD = `#/device/${device(0x09)}`;
/** The demo's SR260 remote, set up with c4_remote: the remote page. */
const REMOTE = `#/remote/${device(0x2b)}`;
/** One drawing of each kind of device, for the row of cut-outs. */
const MODELS = {dimmer: 0x05, "keypad-6": 0x24, "configurable-almond": 0x01, "configurable-black": 0x09, fan: 0x26, outlet: 0x27};

const only = process.argv.includes("--only") ? process.argv.slice(process.argv.indexOf("--only") + 1) : null;
const wanted = (name) => !only || only.some((o) => name.startsWith(o));

function findBrowser() {
    const candidates = [
        process.env.CHROME,
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/bin/microsoft-edge",
    ];
    const found = candidates.find((c) => c && fs.existsSync(c));
    if (!found) throw new Error("No Chrome, Edge or Chromium found: set CHROME to one.");
    return found;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Polls `get` until it returns something truthy. */
async function until(what, get, ms = 20_000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        try {
            const v = await get();
            if (v) return v;
        } catch {}
        await sleep(150);
    }
    throw new Error(`Timed out waiting for ${what}.`);
}

const server = spawn(process.execPath, [path.join(ROOT, "control4_studio", "app", "server.mjs"), "--demo"], {
    env: {...process.env, PORT: String(SERVER_PORT)},
    stdio: "ignore",
});
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "c4s-screenshots-"));
const browser = spawn(
    findBrowser(),
    [
        "--headless=new",
        `--remote-debugging-port=${DEBUG_PORT}`,
        `--user-data-dir=${profile}`,
        "--hide-scrollbars",
        "--no-first-run",
        "--disable-extensions",
        // a page kept for Back would keep its live-updates stream, and six of them use up the browser's connections
        "--disable-features=BackForwardCache",
        "about:blank",
    ],
    {stdio: "ignore"},
);

function stop() {
    server.kill();
    browser.kill();
}

try {
    await until("the demo server", async () => (await fetch(`${BASE}api/devices`)).ok);
    const targets = await until("the browser", async () => {
        const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
        return list.some((t) => t.type === "page") && list;
    });
    const cdp = await connect(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await shoot(cdp);
    cdp.close();
} finally {
    stop();
    await sleep(500);
    fs.rmSync(profile, {recursive: true, force: true});
}

/** A DevTools protocol session: send(method, params) and evaluate(expression). */
async function connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
        ws.addEventListener("open", resolve, {once: true});
        ws.addEventListener("error", reject, {once: true});
    });
    let seq = 0;
    const pending = new Map();
    ws.addEventListener("message", (e) => {
        const m = JSON.parse(e.data);
        const p = pending.get(m.id);
        if (!p) return;
        pending.delete(m.id);
        if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`));
        else p.resolve(m.result);
    });
    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = ++seq;
            pending.set(id, {resolve, reject, method});
            ws.send(JSON.stringify({id, method, params}));
        });
    const evaluate = async (expression) => {
        const r = await send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
    };
    return {send, evaluate, close: () => ws.close()};
}

async function shoot({send, evaluate}) {
    fs.mkdirSync(OUT, {recursive: true});
    await send("Page.enable");
    await send("Runtime.enable");

    const viewport = (width, height, scale) => send("Emulation.setDeviceMetricsOverride", {width, height, deviceScaleFactor: scale, mobile: false});
    const theme = async (t) => {
        await send("Emulation.setEmulatedMedia", {features: [{name: "prefers-color-scheme", value: t}]});
        await evaluate(`localStorage.setItem("c4s.theme", ${JSON.stringify(t)})`);
    };
    /** Opens a page afresh (a change of hash alone keeps what the page read) and waits for `ready` to be drawn. */
    const open = async (hash, ready) => {
        await send("Page.navigate", {url: BASE + hash});
        await sleep(200);
        await send("Page.reload", {ignoreCache: true});
        await sleep(300);
        await until(ready, () => evaluate(`!!document.querySelector(${JSON.stringify(ready)})`));
        // the demo presses a button on the open device every few seconds (to try Find): don't catch a key mid-flash
        await evaluate(`(() => {
            const s = document.createElement("style");
            s.textContent = ".drawing .hit.flash .hit-area { animation: none !important; }";
            document.head.append(s);
        })()`);
        await sleep(1200); // the live states and the drawings' fades
    };
    const save = async (name, clip) => {
        const {data} = await send("Page.captureScreenshot", {format: "png", captureBeyondViewport: !!clip, ...(clip && {clip: {...clip, scale: 1}})});
        const file = path.join(OUT, `${name}.png`);
        fs.writeFileSync(file, Buffer.from(data, "base64"));
        console.log(`${path.relative(ROOT, file)}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
    };
    /** The drawing card down to the end of its button list (not the keycaps panel and the note under it). */
    const drawingCard = () =>
        evaluate(`(() => {
            const card = document.querySelector(".drawing-card");
            const r = card.getBoundingClientRect();
            const stop = card.querySelector(".keycaps, :scope > p.small");
            return {x: r.x, y: r.y, width: r.width, height: (stop ? stop.getBoundingClientRect().top - 4 : r.bottom) - r.y};
        })()`);

    // The demo house starts with a blueprint that differs from Studio's, to show the banner that offers Studio's copy.
    // Take the offer (the demo keeps it in memory), so the screenshots show the page as it usually is.
    await send("Page.navigate", {url: BASE});
    await until("the page", () => evaluate(`document.readyState === "complete"`));
    const status = await evaluate(
        `fetch("api/blueprint/install", {method: "POST", headers: {"Content-Type": "application/json", "X-C4S": "1"}, body: "{}"}).then((r) => r.status)`,
    );
    if (status !== 200) throw new Error(`Installing the demo's blueprint answered ${status}.`);

    for (const t of ["dark", "light"]) {
        await theme(t);
        await viewport(WIDTH, HEIGHT, 1);
        if (wanted("devices")) {
            await open("#/devices", "a[href^='#/device/']");
            await save(`devices-${t}`);
        }
        if (wanted("device-page")) {
            await open(KEYPAD, ".drawing-card");
            await save(`device-page-${t}`);
        }
        if (wanted("drawing")) {
            await viewport(WIDTH, 1400, 2);
            await open(KEYPAD, ".drawing-card");
            await save(`drawing-day-${t}`, await drawingCard());
            await evaluate(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Night").click()`);
            await sleep(800);
            await save(`drawing-night-${t}`, await drawingCard());
            await viewport(WIDTH, HEIGHT, 1);
        }
        if (wanted("remote-page")) {
            await open(REMOTE, ".drawing-card");
            await save(`remote-page-${t}`);
        }
        if (wanted("zigbee2mqtt")) {
            await open("#/zigbee2mqtt", "main table");
            const bottom = await evaluate(`Math.ceil(document.querySelector("main .card:last-of-type").getBoundingClientRect().bottom)`);
            await save(`zigbee2mqtt-${t}`, {x: 0, y: 0, width: WIDTH, height: Math.min(HEIGHT, bottom + 24)});
        }
    }

    // The cut-outs: each device card's drawing on a transparent background, which suits a light page and a dark one.
    if (wanted("model")) {
        await theme("light");
        await viewport(WIDTH, 900, 3);
        await open("#/devices", "a[href^='#/device/']");
        await send("Emulation.setDefaultBackgroundColorOverride", {color: {r: 0, g: 0, b: 0, a: 0}});
        await evaluate(`(() => {
            const s = document.createElement("style");
            s.textContent = "*:not(svg):not(svg *) { background: transparent !important; box-shadow: none !important; border-color: transparent !important; }";
            document.head.append(s);
        })()`);
        for (const [name, n] of Object.entries(MODELS)) {
            const clip = await evaluate(`(() => {
                const e = document.querySelector('a[href="#/device/${device(n)}"] svg.drawing');
                e.scrollIntoView({block: "center"});
                const r = e.getBoundingClientRect();
                return {x: r.x + scrollX - 2, y: r.y + scrollY - 2, width: r.width + 4, height: r.height + 4};
            })()`);
            await sleep(300);
            await save(`model-${name}`, clip);
        }
    }
}
