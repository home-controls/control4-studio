// What the tools that open the page share (screenshots.mjs, smoke.mjs): the demo house on a port of its own, a headless
// Chrome or Edge, and a DevTools protocol session with its page. No library: Node's own fetch and WebSocket.
//
// The browser is $CHROME if set, else the first Chrome, Edge or Chromium found in the usual places.
import {spawn} from "node:child_process";
import {once} from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The demo house's device ids are its device numbers, in hex. */
export const demoId = (n) => n.toString(16).padStart(32, "0");
/** The demo's black configurable keypad with engravings, set up with c4_device. */
export const DEMO_KEYPAD = demoId(0x09);
/** The demo's SR260 remote, set up with c4_remote. */
export const DEMO_REMOTE = demoId(0x2b);
/** The demo's SR260 remote whose battery is low, not set up yet. */
export const DEMO_LOW_REMOTE = demoId(0x2d);
/** The demo's dimmer that shows an LED alert: its bottom LED pulses red while the garage door is open, which it is. */
export const DEMO_ALERT = demoId(0x14);
/** The demo's dimmer that is offline: every entity Zigbee2MQTT made for it is unavailable. */
export const DEMO_OFFLINE = demoId(0x2e);
/** The demo's first keypad, whose keycaps are set, and another fitted the same way, which its set-up can be copied onto. */
export const DEMO_KEYPAD_1 = demoId(0x01);
export const DEMO_KEYPAD_LIKE_1 = demoId(0x2f);
/** The demo's V-ROSW120 receptacle, not set up: one button, drawn as an in-wall receptacle. */
export const DEMO_RECEPTACLE = demoId(0x36);
/** The demo's made-up model, which Studio can't set up yet: Test this device tests it, and it answers and presses its buttons. */
export const DEMO_UNTESTED = demoId(0x37);
/** The demo's KD120 keypad dimmer, not set up: four keycaps, the big one switching its own load and the rest only sending taps. */
export const DEMO_KEYPAD_DIMMER = demoId(0x38);

export function findBrowser() {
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

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Polls `get` until it returns something truthy. */
export async function until(what, get, ms = 20_000) {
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

/** A port nothing listens on: the system picks one, so two runs at once (or a demo left running) never meet. */
function freePort() {
    return new Promise((resolve, reject) => {
        const s = net.createServer();
        s.once("error", reject);
        s.listen(0, "127.0.0.1", () => {
            const {port} = s.address();
            s.close(() => resolve(port));
        });
    });
}

/**
 * Starts a program and keeps only the end of what it writes as errors: why it stopped, if it does. Answers whether it
 * has `ended`, those `errors`, and `stop`, which ends it and waits until it has.
 */
function start(exe, args, env = process.env) {
    const child = spawn(exe, args, {env, stdio: ["ignore", "ignore", "pipe"]});
    let errors = "";
    const keep = (text) => {
        errors = (errors + text).slice(-2000);
    };
    child.stderr.on("data", keep);
    // a program that can't start says so here: without a listener that would end this process
    child.on("error", (e) => keep(e.message));
    const ended = () => child.exitCode !== null || child.signalCode !== null || child.pid === undefined;
    /** Ends it: by `ask` if given (and by force if that takes too long or fails), else by force. */
    const stop = async (ask) => {
        if (!ended()) {
            const gone = once(child, "exit");
            if (ask) ask().catch(() => child.kill());
            else child.kill();
            const force = setTimeout(() => child.kill(), 5000);
            await gone;
            clearTimeout(force);
        }
        child.stderr.destroy();
    };
    return {ended, errors: () => errors.trim(), stop};
}

/**
 * Starts the demo house and a headless browser, each on a free port (the browser's profile is a new folder named
 * after `name`), and waits for both. Answers the page's address, a DevTools session with the browser's one page, and
 * `stop`, which ends both and removes the profile. `env` is added to the demo house's environment (C4S_DEMO_AT, to
 * have it stand still).
 */
export async function openDemo(name, env = {}) {
    const exe = findBrowser();
    const port = await freePort();
    const base = `http://127.0.0.1:${port}/`;
    const server = start(process.execPath, [path.join(ROOT, "control4_studio", "app", "server.mjs"), "--demo"], {
        ...process.env,
        ...env,
        PORT: String(port),
    });
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), `c4s-${name}-`));
    const browser = start(exe, [
        "--headless=new",
        // port 0: the browser picks a free one, and writes it to DevToolsActivePort in its profile
        "--remote-debugging-port=0",
        `--user-data-dir=${profile}`,
        "--hide-scrollbars",
        "--no-first-run",
        "--disable-extensions",
        // a page kept for Back would keep its live-updates stream, and six of them use up the browser's connections
        "--disable-features=BackForwardCache",
        "about:blank",
    ]);
    /** Polls `get` as `until` does, and gives up at once when the server or the browser has stopped, saying why. */
    const untilUp = async (what, program, get) => {
        // a minute: the browser's first start on a new CI runner has taken from 8 to 17 s (a desktop takes under one)
        const v = await until(what, async () => (program.ended() ? "stopped" : get()), 60_000);
        if (v !== "stopped") return v;
        // the last of what it wrote arrives just after it ends
        await sleep(200);
        throw new Error(`${what[0].toUpperCase()}${what.slice(1)} stopped as it started.\n${program.errors()}`.trim());
    };
    let cdp;
    const stop = async () => {
        // asked to close, the browser ends its other processes too, and they let go of the profile; killed, they linger
        await Promise.all([server.stop(), browser.stop(cdp && (() => cdp.send("Browser.close")))]);
        cdp?.close();
        try {
            fs.rmSync(profile, {recursive: true, force: true, maxRetries: 10, retryDelay: 100});
        } catch {
            // still in use: it is in the system's folder for temporary files, and no reason to fail a run that passed
        }
    };
    try {
        await untilUp("the demo server", server, async () => (await fetch(`${base}api/devices`)).ok);
        const targets = await untilUp("the browser", browser, async () => {
            const debugPort = Number.parseInt(fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8"), 10);
            const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
            return list.some((t) => t.type === "page") && list;
        });
        cdp = await connect(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    } catch (e) {
        await stop();
        throw e;
    }
    return {base, cdp, stop};
}

/** A DevTools protocol session: send(method, params), evaluate(expression), and on(event, fn) for what the browser reports. */
export async function connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
        ws.addEventListener("open", resolve, {once: true});
        ws.addEventListener("error", reject, {once: true});
    });
    let seq = 0;
    const pending = new Map();
    const listeners = new Map();
    ws.addEventListener("message", (e) => {
        const m = JSON.parse(e.data);
        if (m.id === undefined) {
            for (const fn of listeners.get(m.method) ?? []) fn(m.params);
            return;
        }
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
    const on = (event, fn) => listeners.set(event, [...(listeners.get(event) ?? []), fn]);
    return {send, evaluate, on, close: () => ws.close()};
}
