// The README's screenshots, from the demo house: `npm run screenshots` (it builds first). It starts its own demo
// server, drives a headless Chrome or Edge through the DevTools protocol (tools/browser.mjs, which says how the
// browser is found), and writes the PNGs to docs/images/. Run it again after a change to the page, and commit the
// images with it.
//
// Two takes give the same pictures, so an image changes only when the page does. For that the demo house stands still
// at one time (C4S_DEMO_AT: nothing presses its buttons, and its runs and last-seen times are dated from then), and
// the browser is given the same time, standing still too, with one time zone and one language.
//
//   node tools/screenshots.mjs [--only <name>...]
import fs from "node:fs";
import path from "node:path";
import {DEMO_KEYPAD, DEMO_REMOTE, demoId, openDemo, ROOT, sleep, until} from "./browser.mjs";

const OUT = path.join(ROOT, "docs", "images");
const WIDTH = 1280;
const HEIGHT = 820;
/** The time the demo house and the page's clock stand still at. */
const AT = "2026-11-30T19:30:00Z";

/** The device page and the day/night drawings. */
const KEYPAD = `#/device/${DEMO_KEYPAD}`;
/** The remote page. */
const REMOTE = `#/remote/${DEMO_REMOTE}`;
/** One drawing of each kind of device, for the row of cut-outs. */
const MODELS = {dimmer: 0x05, "keypad-6": 0x24, "configurable-almond": 0x01, "configurable-black": 0x09, fan: 0x26, outlet: 0x27};

const only = process.argv.includes("--only") ? process.argv.slice(process.argv.indexOf("--only") + 1) : null;
const wanted = (name) => !only || only.some((o) => name.startsWith(o));

const {base: BASE, cdp, stop} = await openDemo("screenshots", {C4S_DEMO_AT: AT});
try {
    await shoot(cdp);
} finally {
    await stop();
}

async function shoot({send, evaluate}) {
    fs.mkdirSync(OUT, {recursive: true});
    await send("Page.enable");
    await send("Runtime.enable");
    // the page's clock: the demo house's time, not moving, read the same way wherever this runs
    await send("Emulation.setTimezoneOverride", {timezoneId: "UTC"});
    await send("Emulation.setLocaleOverride", {locale: "en-US"});
    await send("Page.addScriptToEvaluateOnNewDocument", {
        source: `(() => {
            const at = ${Date.parse(AT)};
            const Real = Date;
            globalThis.Date = class extends Real {
                constructor(...args) {
                    super(...(args.length ? args : [at]));
                }
                static now() {
                    return at;
                }
            };
        })()`,
    });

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
        // don't catch an LED alert's effect mid-step. And the demo house always has a step left (its Zigbee2MQTT
        // instances are there to show an update), which a house that is set up doesn't: its device list has no Getting
        // started panel
        await evaluate(`(() => {
            const s = document.createElement("style");
            s.textContent = ".drawing .led.alert .led-glow { animation: none !important; } .getting-started { display: none !important; }";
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
    /** The drawing card down to the end of its button list (not Recent, the keycaps panel and the note under them). */
    const drawingCard = () =>
        evaluate(`(() => {
            const card = document.querySelector(".drawing-card");
            const r = card.getBoundingClientRect();
            const stop = card.querySelector(".recent, .keycaps, :scope > p.small");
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
        if (wanted("recent")) {
            await viewport(WIDTH, 1400, 2);
            await open(KEYPAD, ".drawing-card .recent .run");
            await save(
                `recent-${t}`,
                await evaluate(`(() => {
                    const r = document.querySelector(".drawing-card .recent").getBoundingClientRect();
                    // from its heading, under the line that parts it from the button list
                    const top = document.querySelector(".drawing-card .recent-head").getBoundingClientRect().top - 6;
                    return {x: r.x - 12, y: top, width: r.width + 24, height: r.bottom + 12 - top};
                })()`),
            );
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
                const e = document.querySelector('a[href="#/device/${demoId(n)}"] svg.drawing');
                e.scrollIntoView({block: "center"});
                const r = e.getBoundingClientRect();
                return {x: r.x + scrollX - 2, y: r.y + scrollY - 2, width: r.width + 4, height: r.height + 4};
            })()`);
            await sleep(300);
            await save(`model-${name}`, clip);
        }
    }
}
