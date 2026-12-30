// The smoke test: `npm run smoke` (it builds first), and CI's `smoke` job. It starts its own demo house, opens the page
// in a headless Chrome or Edge through the DevTools protocol (tools/browser.mjs) and uses it as a person would: the
// device list, Getting started with what is left and folded by hand, Need attention with the offline device, a device's
// page, Recent with what its buttons last did, a change to a button and Save, a number, a time and YAML typed key by key,
// a change made during a save, an earlier version loaded and saved back, a
// button's set-up copied onto another button and saved, a device's set-up copied onto another of its model, a
// device drawn with the LED alert it shows, a receptacle's page with its one button, a remote's page, Studio's blueprint
// installed and the earlier copy put back, what Studio keeps exported to a file and imported from it, Report a problem
// from a device's page, Test this device on a model Studio can't set up (its report and its download), and the
// Zigbee2MQTT tab.
//
// It fails (exit 1, saying which step and why) when a step's part of the page isn't drawn, and on anything the browser
// reports along the way: a console error, an uncaught exception, a request that fails or is answered 400 or above.
//
// A piece of work that adds something to the page adds its step to `steps` below.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
    DEMO_ALERT,
    DEMO_KEYPAD,
    DEMO_KEYPAD_1,
    DEMO_KEYPAD_DIMMER,
    DEMO_KEYPAD_LIKE_1,
    DEMO_LOW_REMOTE,
    DEMO_OFFLINE,
    DEMO_RECEPTACLE,
    DEMO_REMOTE,
    DEMO_UNTESTED,
    openDemo,
    until,
} from "./browser.mjs";

/** Says which step failed and why, and makes this run a failure. */
function failed(step, why) {
    console.error(`FAILED  ${step}\n${why.replace(/^(?=.)/gm, "        ")}`);
    process.exitCode = 1;
}

/** How long ago `from` was, for the log: a step that got slow shows before it times out. */
const took = (from) => `${((Date.now() - from) / 1000).toFixed(1)} s`;

const started = Date.now();
const {base, cdp, stop} = await openDemo("smoke").catch((e) => {
    failed("the demo house and the browser", e.message);
    process.exit();
});
const {send, evaluate, on} = cdp;
console.log(`ok      the demo house and the browser (${took(started)})`);

/** What the browser reported that a working page never causes. */
const problems = [];
/** The requests under way, by the browser's id for each. */
const inFlight = new Map();
let requests = 0;
/**
 * What only Home Assistant has, so the demo house answers 404: Home Assistant's own Roboto font, for a computer
 * without one (web/src/kit/fonts-ha.css), and the tab's icon, which the browser asks for by itself (inside Home
 * Assistant the page is in its frame, and the tab is Home Assistant's).
 */
const ONLY_IN_HOME_ASSISTANT = ["GET /static/fonts/roboto/", "GET /favicon.ico"];

// an error's description goes on to say where it was thrown, in the built page's one long line: the start says enough
const start = (text) => text.split("\n").slice(0, 4).join("\n");
// a part of the page that throws while it draws comes this way: the page shows what went wrong in its place and writes
// the error to the console (web/src/PageError.tsx), so nothing is left uncaught
on("Runtime.consoleAPICalled", ({type, args}) => {
    if (type === "error" || type === "assert") problems.push(`console.${type}: ${start(args.map((a) => a.value ?? a.description ?? a.type).join(" "))}`);
});
on("Runtime.exceptionThrown", ({exceptionDetails: d}) => {
    problems.push(`uncaught: ${start(d.exception?.description ?? d.text)}`);
});
// what the browser itself logs as an error (a blocked script, say); failed requests are told in full below
on("Log.entryAdded", ({entry}) => {
    if (entry.level === "error" && entry.source !== "network") problems.push(`browser: ${entry.text}${entry.url ? ` (${entry.url})` : ""}`);
});
on("Network.requestWillBeSent", ({requestId, request, type}) => {
    requests++;
    // the live-updates stream stays open for as long as the page does
    inFlight.set(requestId, {what: `${request.method} ${request.url.replace(base, "/")}`, stream: type === "EventSource"});
});
on("Network.responseReceived", ({requestId, response}) => {
    const what = inFlight.get(requestId)?.what ?? response.url;
    const expected = response.status === 404 && ONLY_IN_HOME_ASSISTANT.some((o) => what.startsWith(o));
    if (response.status >= 400 && !expected) problems.push(`${what} was answered ${response.status}`);
});
on("Network.loadingFinished", ({requestId}) => inFlight.delete(requestId));
on("Network.loadingFailed", ({requestId, errorText, canceled}) => {
    // cancelled is the page's own doing (it left before an answer came), not a failure
    if (!canceled) problems.push(`${inFlight.get(requestId)?.what ?? "a request"} failed: ${errorText}`);
    inFlight.delete(requestId);
});

/** Throws what the browser reported, if anything. */
function check() {
    if (problems.length) throw new Error(problems.join("\n"));
}

/** Waits until `expression` is true on the page; a problem the browser reports ends the wait at once. */
async function see(what, expression) {
    await until(what, async () => problems.length > 0 || (await evaluate(`!!(${expression})`)));
    check();
}

/** Waits until every request but the live-updates stream has its answer. */
async function quiet() {
    await until("the page's requests to finish", () => problems.length > 0 || [...inFlight.values()].every((r) => r.stream));
    check();
}

/** Clicks the element `expression` finds, as the page's own handlers see a click. */
async function click(what, expression) {
    const missing = await evaluate(`(() => {
        const e = ${expression};
        if (!e) return "isn't on the page";
        if (e.disabled) return "is disabled";
        e.scrollIntoView({block: "center"});
        e.click();
    })()`);
    if (missing) throw new Error(`${what} ${missing}.`);
}

/** Presses the keys of `text` one by one, in whatever has the keyboard, as a person types. */
async function type(text) {
    for (const c of text) {
        const key = c === "\n" ? {key: "Enter", text: "\r", windowsVirtualKeyCode: 13} : {key: c, text: c};
        await send("Input.dispatchKeyEvent", {type: "keyDown", ...key});
        await send("Input.dispatchKeyEvent", {type: "keyUp", key: key.key});
        // the page draws again between two keys
        await evaluate("new Promise((r) => setTimeout(r, 30))");
    }
}

/** Puts the keyboard in the field `expression` finds, with what is in it selected: the next key replaces it. */
async function into(what, expression) {
    const missing = await evaluate(`(() => {
        const e = ${expression};
        if (!e) return "isn't on the page";
        for (let d = e.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
        e.focus();
        e.select?.();
    })()`);
    if (missing) throw new Error(`${what} ${missing}.`);
}

const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
/** The first `selector` whose text has `text` in it. */
const withText = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)}))`;
/** What the server answers the page for `path`, now. */
const api = (path) => evaluate(`fetch("api/${path}", {cache: "no-store"}).then((r) => r.json())`);
/** Whether button 1 of the keypad holds to dim, as the server has it. */
const storedHold = async () => (await api(`devices/${DEMO_KEYPAD}`)).device.config.buttons[0].hold;

/** A device's or a remote's page, drawn: not its skeleton, and with its drawing. */
const EDITING = ".page.editing:not([aria-busy])";
const HOLD = `.button-editor button[role="switch"][aria-label="Hold to dim"]`;
const holdIs = (on) => `${q(HOLD)}?.getAttribute("aria-checked") === "${on}"`;
const unsaved = `${q(".save-bar .btn.primary")} && !${q(".save-bar .btn.primary")}.disabled`;
/** A blueprint's banner, the blueprints' earlier copies at the foot of the device list, and the yes to a question that replaces something. */
const BLUEPRINT_BANNER = ".banner.blueprint-banner";
const EARLIER_COPIES = "details.earlier-copies";
const ANSWER_YES = ".dialog .dialog-btns .btn.danger";
/** Getting started, at the top of the device list: the panel, one of its steps in a state (done, todo, waiting), and the steps left. */
const STARTED = ".getting-started";
const startStep = (id, state) => `${STARTED} .gs-step.${state}[data-step="${id}"]`;
const stepsLeft = (n) => `${q(`${STARTED} .gs-left`)}?.textContent.trim() === "${n} of 6 steps left"`;

/** Export and import, at the foot of the device list. */
const EXPORT_IMPORT = "details.export-import";
/** Where the browser saves the export: a folder of this run's own, removed when the run is over. */
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), "c4s-smoke-export-"));

/** Copying a set-up: its sheet, a device's plan in it (whether it will be copied), and what became of a device. */
const COPY_SHEET = ".dialog.copy-sheet";
const copyPlan = (id, goes) => `${COPY_SHEET} .copy-plan[data-device="${id}"][data-goes="${goes}"]`;
const copyOutcome = (id, outcome) => `${COPY_SHEET} .copy-outcome[data-device="${id}"][data-outcome="${outcome}"]`;

/** Whether button 1 of the keypad held to dim before the test changed it. */
let heldBefore;

const steps = [
    [
        "the device list",
        async () => {
            await send("Page.navigate", {url: base});
            await see("the device list", `${q(`a[href="#/device/${DEMO_KEYPAD}"] svg.drawing`)} && ${q(`a[href="#/remote/${DEMO_REMOTE}"]`)}`);
        },
    ],
    [
        "Getting started: what is left, and folded by hand",
        async () => {
            // the demo house has three steps left: a control4-z2m too old for its remotes, an older c4_device, a device without its events entity
            await see("Getting started, with three steps left", stepsLeft(3));
            await see("MQTT and Zigbee2MQTT ticked", `${q(startStep("mqtt", "done"))} && ${q(startStep("zigbee2mqtt", "done"))}`);
            await see(
                "the first step to do open, and only it: control4-z2m, with its update",
                `document.querySelectorAll("${STARTED} .gs-step.open").length === 1 && ${withText(`${startStep("control4-z2m", "todo")}.open .gs-items button`, "Update to v0.5.0")}`,
            );
            await see(
                "the blueprints step closed, saying what is wrong",
                `${q(`${startStep("blueprints", "todo")} .gs-summary`)}?.textContent === "c4_device differs from Studio's"`,
            );
            if ((await api("blueprint")).same) throw new Error("The demo house's c4_device is Studio's already, under a step that says it differs.");
            // the open panel speaks for the blueprint on the device list: its banner doesn't say the same above it
            await see("no blueprint banner while the panel is open", `!${q(BLUEPRINT_BANNER)}`);
            await click("Hide", q(`${STARTED} .gs-fold`));
            await see(
                "the panel folded to its line",
                `${q(`${STARTED}.folded`)} && ${q("#gs-steps")}?.hidden && ${q(`${STARTED} .gs-fold`)}?.getAttribute("aria-expanded") === "false"`,
            );
            // folded, the banner is back: the step that installs from it, below, finds it on the device list
            await see("the blueprint's banner again", withText(`${BLUEPRINT_BANNER} button`, "Install Studio's copy"));
        },
    ],
    [
        "Need attention shows the offline device",
        async () => {
            const offline = `a[href="#/device/${DEMO_OFFLINE}"]`;
            const status = (card) => `${q(`${card} .status`)}?.textContent`;
            await click("The Need attention filter", withText(".list-filters button", "Need attention"));
            await see("the offline dimmer under Need attention, saying Offline", `${status(offline)} === "Offline"`);
            await see("the remote low on battery there too", `${status(`a[href="#/remote/${DEMO_LOW_REMOTE}"]`)} === "Battery low"`);
            await see("a device with nothing wrong left out", `!${q(`a[href="#/device/${DEMO_KEYPAD}"]`)}`);
            await click("The offline dimmer's card", q(offline));
            await see("Offline in its page's header", withText(`${EDITING} .head-chips .chip.bad`, "Offline"));
            await click("Devices (back to the list)", q("a.back"));
            await see("the whole device list again", q(`a[href="#/device/${DEMO_KEYPAD}"] svg.drawing`));
        },
    ],
    [
        "a device's page",
        async () => {
            const {device} = await api(`devices/${DEMO_KEYPAD}`);
            await click("The keypad's card", q(`a[href="#/device/${DEMO_KEYPAD}"]`));
            await see("the device's page", `${q(`${EDITING} h1`)}?.textContent === ${JSON.stringify(device.name)}`);
            await see("the device's drawing and its button editor", `${q(`${EDITING} .drawing-card svg.drawing`)} && ${q(HOLD)}`);
            await see("when it was last seen, in its header", withText(`${EDITING} .head-chips .chip`, "Last seen"));
        },
    ],
    [
        "Recent: what its buttons last did",
        async () => {
            const {automation, runs} = await api(`devices/${DEMO_KEYPAD}/runs`);
            if (!automation || !runs.length) throw new Error("The demo house has no runs for the keypad's automation.");
            const run = `${EDITING} section.recent .recent-list > .run`;
            await see("Recent under the drawing, with a run and what it did", `${q(`${run} .run-did`)}?.textContent.trim()`);
            // the link Home Assistant's own trace page has for a run (a demo press adds runs, so any run's will do)
            const trace = `/config/automation/trace/${encodeURIComponent(automation)}?run_id=`;
            await see(
                "the run's link to its trace in Home Assistant",
                `(${q(`${run} a.run-trace`)}?.getAttribute("href") ?? "").slice(0, ${trace.length}) === ${JSON.stringify(trace)} && /=[0-9a-f]{32}$/.test(${q(`${run} a.run-trace`)}.getAttribute("href"))`,
            );
            await see("what Home Assistant keeps, said under the list", withText(`${EDITING} section.recent .recent-note`, "Home Assistant keeps"));
            await see("the selected button's last press, on its panel", q(`${EDITING} .button-editor .last-press`));
        },
    ],
    [
        "change a button and save",
        async () => {
            heldBefore = await storedHold();
            await see("button 1 as the server has it", holdIs(heldBefore));
            await click("Hold to dim", q(HOLD));
            await see("the change in the editor, and Save", `${holdIs(!heldBefore)} && ${unsaved}`);
            await click("Save", q(".save-bar .btn.primary"));
            await see("the save to finish", `!${q(".save-bar")} && ${holdIs(!heldBefore)}`);
            if ((await storedHold()) !== !heldBefore) throw new Error("Saved, but the server doesn't have the change.");
        },
    ],
    [
        "type a number, a time and an action as YAML, and take them back",
        async () => {
            const has = (e, value) => `${e}?.value === ${JSON.stringify(value)}`;
            const discard = async () => {
                await click("Discard", withText(".save-bar .btn", "Discard"));
                await click("Discard, in its question", q(ANSWER_YES));
                await see("nothing unsaved", `!${q(".save-bar")}`);
            };
            // a number: its digits stay as they are typed; out of range or emptied, it goes back to what it was
            const number = q('.settings:not(.device-settings) input[type="number"][max="100"]');
            const before = await evaluate(`${number}.value`);
            await into("A number setting", number);
            await type("35");
            await see("the number as typed, and Save", `${has(number, "35")} && ${unsaved}`);
            await type("0");
            await evaluate(`${number}.blur()`);
            await see("the number it had, for one out of range", `${has(number, before)} && !${q(".save-bar")}`);
            // a time: its parts, one after the other
            const time = q('.settings input[type="time"]');
            await into("A time setting", time);
            await type("1145");
            // (23:45 where the browser's clock has AM and PM, and the time was a PM one)
            await see("the time as typed", `/^(11|23):45/.test(${time}?.value) && ${unsaved}`);
            const typed = await evaluate(`${time}.value`);
            await evaluate(`(() => { const e = ${time}; e.value = ""; e.dispatchEvent(new Event("input", {bubbles: true})); e.blur(); })()`);
            await see("the time it had, for one emptied", has(time, typed));
            await discard();
            // an action as YAML: the text stays as it is typed, also while it reads as one of the simple forms
            const action = `[...document.querySelectorAll(".button-editor .action-editor")].at(-1)`;
            const box = `${action}?.querySelector("textarea.yaml-input")`;
            await evaluate(`(() => {
                const s = ${action}.querySelector("select");
                s.value = "yaml";
                s.dispatchEvent(new Event("change", {bubbles: true}));
            })()`);
            await see("the YAML box", box);
            const yaml = "- event: one\n- delay: 5";
            await into("The YAML box", box);
            await type(yaml);
            await see("the YAML as typed, and Save", `${has(box, yaml)} && ${unsaved}`);
            await discard();
        },
    ],
    [
        "a change made while a save is under way is kept",
        async () => {
            const night = q('.settings:not(.device-settings) input[type="number"][max="100"]');
            const before = await evaluate(`${night}.value`);
            // the server's answer to the save waits until it is let go
            await evaluate(`(() => {
                const real = window.fetch;
                const gate = new Promise((go) => { window.letGo = go; });
                window.fetch = async (url, o) => {
                    const answer = await real(url, o);
                    if (String(url).endsWith("/save")) { window.fetch = real; await gate; }
                    return answer;
                };
            })()`);
            await click("Hold to dim", q(HOLD));
            await see("Save", unsaved);
            await click("Save", q(".save-bar .btn.primary"));
            await see("the save under way", withText(".save-bar .btn", "Saving"));
            await into("A number setting", night);
            await type("35");
            await see("no word of a change in Home Assistant, which is the save's own", `!${withText(".save-text", "Changed in Home Assistant")}`);
            await evaluate("window.letGo()");
            await see("the later change kept, and only it unsaved", `${night}?.value === "35" && ${withText(".save-text", "1 unsaved change")} && ${unsaved}`);
            if ((await storedHold()) !== heldBefore) throw new Error("Saved, but the server doesn't have what was saved.");
            await into("The number setting", night);
            await type(before);
            await see("nothing unsaved", `!${q(".save-bar")}`);
            // as the step before left it, for the next one
            await click("Hold to dim", q(HOLD));
            await see("Save", unsaved);
            await click("Save", q(".save-bar .btn.primary"));
            await see("the save to finish", `!${q(".save-bar")} && ${holdIs(!heldBefore)}`);
        },
    ],
    [
        "load an earlier version",
        async () => {
            const earlier = withText("details.setting-group", "Earlier versions");
            await see("Earlier versions, with what the save replaced", `${earlier}?.querySelector("li button")`);
            await click("Earlier versions", `${earlier}?.querySelector("summary")`);
            await see("Earlier versions to open", `${earlier}?.open`);
            await click("Load into the editor", `${earlier}?.querySelector("li button")`);
            await see("the earlier version in the editor, and Save", `${holdIs(heldBefore)} && ${unsaved}`);
            await click("Save", q(".save-bar .btn.primary"));
            await see("the save to finish", `!${q(".save-bar")} && ${holdIs(heldBefore)}`);
            if ((await storedHold()) !== heldBefore) throw new Error("Saved, but the server doesn't have the earlier version.");
        },
    ],
    [
        "copy a button's set-up to another button of the device, and save",
        async () => {
            const buttons = async () => (await api(`devices/${DEMO_KEYPAD}`)).device.config.buttons;
            // the other LEDs a button lights are its own: they never come over
            const copied = (b) => JSON.stringify({...b, led: []});
            const before = await buttons();
            if (copied(before[0]) === copied(before[1])) throw new Error("The demo keypad's buttons 1 and 2 are set up alike: nothing to copy.");
            await click("Copy to…, on button 1's panel", q(`${EDITING} .button-editor [data-copy="button"]`));
            await see(
                "the sheet, with the device's other buttons and the other devices",
                `${q(`${COPY_SHEET} [data-copy-button="${DEMO_KEYPAD}:2"]`)} && ${q(`${COPY_SHEET} .copy-device svg.drawing`)}`,
            );
            await click("Button 2", q(`${COPY_SHEET} [data-copy-button="${DEMO_KEYPAD}:2"]`));
            await click("See what comes over", q(`${COPY_SHEET} .copy-next`));
            await see(
                "what comes over to button 2, before anything is changed",
                `${withText(`${copyPlan(DEMO_KEYPAD, true)} .copy-came li`, "Button 2: ")} && !${q(".save-bar")}`,
            );
            await see("what doesn't, and why", withText(`${copyPlan(DEMO_KEYPAD, true)} .copy-left li`, "that button's own"));
            await click("Copy into this page", q(`${COPY_SHEET} .copy-go`));
            await see("the copy as unsaved changes: the sheet gone, and Save", `!${q(COPY_SHEET)} && ${unsaved}`);
            if (copied((await buttons())[1]) !== copied(before[1])) throw new Error("Copied, and the server has it before Save.");
            await click("Save", q(".save-bar .btn.primary"));
            await see("the save to finish", `!${q(".save-bar")}`);
            const after = await buttons();
            if (copied(after[1]) !== copied(after[0])) throw new Error("Saved, but the server's button 2 isn't set up as button 1 is.");
            if (JSON.stringify(after[1].led) !== JSON.stringify(before[1].led)) throw new Error("The copy changed the LEDs button 2 lights.");
        },
    ],
    [
        "copy a device's set-up to another of its model, and see it on that device's page",
        async () => {
            const config = async (id) => (await api(`devices/${id}`)).device.config;
            const source = await config(DEMO_KEYPAD_1);
            const before = await config(DEMO_KEYPAD_LIKE_1);
            if (source.buttons[4].mode !== "room_master" || before.buttons[4].mode === "room_master")
                throw new Error("The demo's Keypad 1 and the keypad fitted like it aren't set up as this step takes them to be.");
            await click("Devices (back to the list)", q("a.back"));
            await see("the device list", q(`a[href="#/device/${DEMO_KEYPAD_1}"] svg.drawing`));
            await click("Keypad 1's card", q(`a[href="#/device/${DEMO_KEYPAD_1}"]`));
            await see(
                "Keypad 1's page, and Copy its set-up to…",
                `${q(`${EDITING} .page-head [data-copy="device"]`)} && !${q(`${EDITING} .page-head [data-copy="device"]`)}?.disabled`,
            );
            await click("Copy its set-up to…", q(`${EDITING} .page-head [data-copy="device"]`));
            await see("the keypads of its model, drawn", q(`${COPY_SHEET} label.copy-device svg.drawing`));
            // a keypad whose keycaps aren't set can be picked, and is refused with the reason
            await click("The keypad fitted like it", q(`${COPY_SHEET} [data-copy-device="${DEMO_KEYPAD_LIKE_1}"]`));
            await click("The keypad whose keycaps aren't set", q(`${COPY_SHEET} [data-copy-device="${DEMO_KEYPAD}"]`));
            await click("See what comes over", q(`${COPY_SHEET} .copy-next`));
            await see("what comes over to the keypad fitted like it", withText(`${copyPlan(DEMO_KEYPAD_LIKE_1, true)} .copy-came li`, "Automation settings: "));
            await see("why the other is not copied onto", `${q(copyPlan(DEMO_KEYPAD, false))}?.textContent.includes("keycaps are not set")`);
            if ((await config(DEMO_KEYPAD_LIKE_1)).buttons[4].mode === "room_master") throw new Error("Saved before Copy was pressed.");
            await click("Copy, and save on 1 device", withText(`${COPY_SHEET} .copy-go`, "save on 1 device"));
            await see(
                "it saved on the one, and the other left as it was",
                `${q(copyOutcome(DEMO_KEYPAD_LIKE_1, "saved"))} && ${q(copyOutcome(DEMO_KEYPAD, "left"))}`,
            );
            const after = await config(DEMO_KEYPAD_LIKE_1);
            if (after.buttons[4].mode !== "room_master" || JSON.stringify(after.settings) !== JSON.stringify(source.settings))
                throw new Error("Saved, but the server's copy doesn't have Keypad 1's buttons and settings.");
            if (JSON.stringify(after.buttons.map((b) => b.targets)) !== JSON.stringify(before.buttons.map((b) => b.targets)))
                throw new Error("The copy changed the keypad's own Targets.");
            await click("Open it", q(`${copyOutcome(DEMO_KEYPAD_LIKE_1, "saved")} a`));
            const {device} = await api(`devices/${DEMO_KEYPAD_LIKE_1}`);
            await see("that keypad's page, without the sheet", `${q(`${EDITING} h1`)}?.textContent === ${JSON.stringify(device.name)} && !${q(COPY_SHEET)}`);
            await see(
                "the copy on its page: button 5 is the Room master, and nothing is unsaved",
                `${q(`${EDITING} .button-list li:nth-child(5) .button-row-does`)}?.textContent.includes("Room master") && !${q(".save-bar")}`,
            );
            await see("what it had before, under its Earlier versions", `${withText("details.setting-group", "Earlier versions")}?.querySelector("li button")`);
        },
    ],
    [
        "a device drawn with the LED alert it shows",
        async () => {
            const card = `a[href="#/device/${DEMO_ALERT}"]`;
            // the alert's effect, on the LED it names: the bottom one of the two
            const pulsing = (drawing) =>
                `[...document.querySelectorAll(${JSON.stringify(`${drawing} .led`)})].map((e) => e.matches(".alert.fx-pulse")).join() === "false,true"`;
            await click("Devices (back to the list)", q("a.back"));
            await see("the alert on the device's small drawing in the list", pulsing(`${card} svg.drawing`));
            await see("the list saying which alert", `${q(`${card} .device-pic`)}?.title.includes("Garage door open is showing")`);
            await click("The dimmer's card", q(card));
            await see("the alert on the device's drawing", pulsing(`${EDITING} .drawing-card svg.drawing`));
            await see(
                "the page saying which alert shows",
                withText(`${EDITING} .drawing-card .alert-now`, "Garage door open is showing: pulsing red on Bottom."),
            );
        },
    ],
    [
        "a number typed into a device's own setting is set once, whole",
        async () => {
            const number = q('.device-settings input[type="number"][max="100"]');
            const [name, before] = await evaluate(`[${number}?.getAttribute("aria-label"), ${number}?.value]`);
            const now = async () => (await api(`devices/${DEMO_ALERT}`)).device.settings.find((s) => s.name === name)?.state;
            await into("The setting", number);
            await type("42");
            await see("the number as typed, with the keyboard still in it", `${number}?.value === "42" && document.activeElement === ${number}`);
            if (Number(await now()) !== Number(before)) throw new Error(`${name} was set to ${await now()} before the number was typed.`);
            await type("\n");
            await see("the device's answer", withText(".toasts", `${name}: 42`));
            if (Number(await now()) !== 42) throw new Error(`${name} is ${await now()}, not 42.`);
            await into("The setting", number);
            await type(`${before}\n`);
            await until("the setting as it was", async () => Number(await now()) === Number(before));
        },
    ],
    [
        "a receptacle's page: its one button, drawn",
        async () => {
            const card = `a[href="#/device/${DEMO_RECEPTACLE}"]`;
            await click("Devices (back to the list)", q("a.back"));
            await see("the receptacle's small drawing in the list", q(`${card} svg.drawing`));
            await click("The receptacle's card", q(card));
            await see(
                "its drawing, with its one button",
                `document.querySelectorAll(${JSON.stringify(`${EDITING} .drawing-card svg.drawing [data-button]`)}).length === 1`,
            );
        },
    ],
    [
        "the keypad dimmer: its keycaps, and which of its buttons switch its own load",
        async () => {
            const card = `a[href="#/device/${DEMO_KEYPAD_DIMMER}"]`;
            await click("Devices (back to the list)", q("a.back"));
            await see("the keypad dimmer's small drawing in the list", q(`${card} svg.drawing`));
            await click("The keypad dimmer's card", q(card));
            await see(
                "its drawing, with its four keycaps",
                `document.querySelectorAll(${JSON.stringify(`${EDITING} .drawing-card svg.drawing [data-button]`)}).length === 4`,
            );
            await see("what its buttons switch", withText(`${EDITING} .paddle-mode`, "Button 1 switches its own load; Button 2 works its Targets only"));
        },
    ],
    [
        "a remote's page",
        async () => {
            const {remote} = await api(`remotes/${DEMO_REMOTE}`);
            await click("Devices (back to the list)", q("a.back"));
            await see("the device list", q(`a[href="#/remote/${DEMO_REMOTE}"]`));
            await click("The remote's card", q(`a[href="#/remote/${DEMO_REMOTE}"]`));
            await see("the remote's page", `${q(`${EDITING} h1`)}?.textContent === ${JSON.stringify(remote.name)}`);
            await see("the remote's drawing", q(`${EDITING} .drawing-card svg`));

            // menu 1 (on List) can run List's action first: the switch marks the menu edited, and turned back it isn't
            const runsAction = q(`#menu-1 button[role="switch"][aria-label="Menu 1: also run the key's action"]`);
            await click("Menu 1", q("#menu-1 > summary"));
            await see("menu 1 open, with its switch off", `${q("#menu-1")}?.open && ${runsAction}?.getAttribute("aria-checked") === "false"`);
            await click("Also run the key's action", runsAction);
            await see(
                "the switch on, and menu 1 edited",
                `${runsAction}?.getAttribute("aria-checked") === "true" && ${withText("#menu-1 > summary", "edited")}`,
            );
            await click("Also run the key's action, back off", runsAction);
            await see(
                "the switch off, and menu 1 as it was",
                `${runsAction}?.getAttribute("aria-checked") === "false" && !${withText("#menu-1 > summary", "edited")}`,
            );
        },
    ],
    [
        "install Studio's blueprint, then put the earlier copy back",
        async () => {
            // the demo house starts with an older c4_device than Studio's: the banner offers Studio's copy
            const same = async () => (await api("blueprint")).same;
            const install = withText(`${BLUEPRINT_BANNER} button`, "Install Studio's copy");
            const kept = `${q(EARLIER_COPIES)}?.querySelector('.copy-list[data-blueprint="c4_device"] li button')`;
            await click("The Devices tab", q(`nav[aria-label="Pages"] a[href="#/devices"]`));
            await see("the device list, and the blueprint's banner", `${q(`a[href="#/device/${DEMO_KEYPAD}"]`)} && ${install}`);
            if (await same()) throw new Error("The demo house's c4_device is Studio's already, under a banner that says it differs.");
            await click("Install Studio's copy", install);
            await see("the question before the install", q(ANSWER_YES));
            await click("Install", q(ANSWER_YES));
            await see("the install to finish: no banner", `!${q(BLUEPRINT_BANNER)} && !${q(ANSWER_YES)}`);
            if (!(await same())) throw new Error("Installed, but the server doesn't have Studio's copy.");

            // with the banner gone, the copy the install replaced is at the foot of the list
            await see("Earlier blueprint copies, with what the install replaced", kept);
            await click("Earlier blueprint copies", `${q(EARLIER_COPIES)}?.querySelector("summary")`);
            await see("Earlier blueprint copies to open", `${q(EARLIER_COPIES)}?.open`);
            await click("Put back", kept);
            await see("the question before the put-back", q(ANSWER_YES));
            await click("Put back, in answer", q(ANSWER_YES));
            await see("the put-back to finish: the banner again, with both copies", withText(`${BLUEPRINT_BANNER} button`, "Earlier copies (2)"));
            if (await same()) throw new Error("Put back, but the server still has Studio's copy.");
            const {backups} = await api("blueprints/c4_device/backups");
            if (backups.length !== 2 || !backups[0].studios || !backups[1].current)
                throw new Error(`Put back, but the copies kept aren't Studio's, then the one put back: ${JSON.stringify(backups)}`);
        },
    ],
    [
        "Getting started: Studio's c4_device installed from it ticks its step",
        async () => {
            // still folded, as it was left: nothing else went missing. The copy put back above is the older one again
            await see("Getting started still folded", q(`${STARTED}.folded`));
            await click("Show", q(`${STARTED} .gs-fold`));
            await see("the panel open, and no blueprint banner", `${stepsLeft(3)} && !${q("#gs-steps")}?.hidden && !${q(BLUEPRINT_BANNER)}`);
            const install = withText(`${startStep("blueprints", "todo")}.open .gs-items button`, "Install Studio's copy");
            await click("The blueprints step", q(`${startStep("blueprints", "todo")} .gs-line`));
            await see("the blueprints step open, with Studio's copy to install", install);
            await click("Install Studio's copy", install);
            await see("the question before the install", q(ANSWER_YES));
            await click("Install", q(ANSWER_YES));
            await see("the blueprints step ticked, and two steps left", `${q(startStep("blueprints", "done"))} && ${stepsLeft(2)} && !${q(ANSWER_YES)}`);
            await see("the step closed again, and no banner", `!${q(`${startStep("blueprints", "done")}.open`)} && !${q(BLUEPRINT_BANNER)}`);
            if (!(await api("blueprint")).same) throw new Error("Ticked, but the server doesn't have Studio's copy.");
            const {steps: served, next} = await api("getting-started");
            if (served.find((x) => x.id === "blueprints")?.state !== "done" || next !== "control4-z2m")
                throw new Error(`Ticked, but the server's steps don't say so: ${JSON.stringify(served.map((x) => [x.id, x.state]))}`);
        },
    ],
    [
        "export what Studio keeps, change a finish, and import it back",
        async () => {
            const card = `a[href="#/device/${DEMO_KEYPAD}"]`;
            /** The keypad's finish, as the server has it and as its card is drawn. */
            const finish = async () => (await api("devices")).previews[DEMO_KEYPAD].finish;
            const drawnIn = (name) => `${q(`${card} svg.drawing`)}?.style.getPropertyValue("--c4-plate-fill").includes("plate-${name}")`;
            const said = (text) => withText(`${EXPORT_IMPORT} [aria-live] *`, text);
            if ((await finish()) !== "Black") throw new Error("The demo house's keypad isn't Black to begin with.");
            await see("the keypad drawn in Black", drawnIn("black"));

            // Export: the link saves the file, as a browser does
            await click("Export and import", `${q(EXPORT_IMPORT)}?.querySelector("summary")`);
            await see("Export and import to open", `${q(EXPORT_IMPORT)}?.open`);
            await send("Browser.setDownloadBehavior", {behavior: "allow", downloadPath: downloads});
            await click("Export to a file", `${q(EXPORT_IMPORT)}?.querySelector("a[download]")`);
            const saved = await until("the export to be saved as a file", () =>
                fs.readdirSync(downloads).find((f) => /^control4-studio-export-\d{4}-\d{2}-\d{2}\.json$/.test(f)),
            );
            const file = path.join(downloads, saved);
            const exported = JSON.parse(fs.readFileSync(file, "utf8"));
            const keypad = exported.devices?.find((d) => d.id === DEMO_KEYPAD);
            if (exported.format !== "control4-studio-export" || keypad?.appearance?.finish !== "Black" || !/^0x[0-9a-f]{16}$/.test(keypad?.ieee))
                throw new Error(`The file saved isn't the export, with the keypad in Black by its Zigbee address: ${JSON.stringify(exported).slice(0, 400)}`);

            // the finish is changed, as a device's page changes it
            await evaluate(
                `fetch("api/devices/${DEMO_KEYPAD}/appearance", {method: "POST", headers: {"Content-Type": "application/json", "X-C4S": "1"}, body: JSON.stringify({...${JSON.stringify(keypad.appearance)}, finish: "Ivory"})}).then((r) => r.json())`,
            );
            if ((await finish()) !== "Ivory") throw new Error("The keypad's finish didn't change to Ivory.");
            await click("Refresh", q(`button[aria-label="Refresh"]`));
            await see("the keypad drawn in Ivory", drawnIn("ivory"));

            // Import: the file is handed to the page's file box, as picking it does
            const {root} = await send("DOM.getDocument");
            const {nodeId} = await send("DOM.querySelector", {nodeId: root.nodeId, selector: `${EXPORT_IMPORT} input[type="file"]`});
            if (!nodeId) throw new Error("Import's file box isn't on the page.");
            await send("DOM.setFileInputFiles", {files: [file], nodeId});
            await see("what the import would change: the finish here stays, until asked to replace it", said("Finish stays Ivory (the file has Black)"));
            if ((await finish()) !== "Ivory") throw new Error("Reading the file changed the finish before Import was pressed.");
            await click("Replace what is here", `${q(EXPORT_IMPORT)}?.querySelector(".import-replace input")`);
            await see(
                "the finish to be replaced, and Import",
                `${said("Finish: Black, in place of Ivory")} && ${withText(`${EXPORT_IMPORT} .btn.primary`, "Import 1 change")}`,
            );
            await click("Import 1 change", withText(`${EXPORT_IMPORT} .btn.primary`, "Import 1 change"));
            await see("the import to finish", withText(`${EXPORT_IMPORT} .import-done`, "Imported 1 change"));
            if ((await finish()) !== "Black") throw new Error("Imported, but the server doesn't have the finish back.");
            await see("the keypad drawn in Black again", drawnIn("black"));
        },
    ],
    [
        "Report a problem: the report, with no name of the house's in it, and its GitHub link",
        async () => {
            const {devices} = await api("devices");
            const keypad = devices.find((d) => d.id === DEMO_KEYPAD);
            const names = [...new Set(devices.flatMap((d) => [d.name, d.area]).filter(Boolean))];
            const {version} = await api("meta");
            await click("The keypad's card", q(`a[href="#/device/${DEMO_KEYPAD}"]`));
            await see("the keypad's page", q(EDITING));
            // an error the page didn't catch, naming the device and an address: the report keeps it, cleaned
            await evaluate(`window.dispatchEvent(new ErrorEvent("error", {message: ${JSON.stringify(`Smoke: ${keypad.name} failed at 192.0.2.20`)}}))`);
            await click("Report a problem, in the header", q(`header button[aria-label="Report a problem"]`));
            const SHEET = ".dialog.report-sheet";
            const text = `${q(`${SHEET} textarea.report-text`)}?.value`;
            await see(
                "the report, with Studio's version",
                `${q(`${SHEET}:not([aria-busy="true"])`)} && ${text}?.includes("Control4 Studio ${version} (demo)")`,
            );
            const report = await evaluate(text);
            const said = (what) => {
                if (!report.includes(what)) throw new Error(`The report doesn't say "${what}":\n${report}`);
            };
            said(`Page: a device's page, ${keypad.model}`);
            said("Smoke: device ");
            said("failed at [ip]");
            const named = names.filter((n) => report.toLowerCase().includes(n.toLowerCase()));
            if (named.length) throw new Error(`The report names the house's ${named.join(", ")}:\n${report}`);
            const link = await evaluate(`${q(`${SHEET} a.report-open`)}?.href`);
            const url = new URL(link);
            const form = Object.fromEntries(url.searchParams);
            if (!link.startsWith("https://github.com/home-controls/control4-studio/issues/new?") || form.template !== "bug_report.yml" || link.length > 8000)
                throw new Error(`Open on GitHub doesn't open the bug report form, or its link is too long (${link.length}): ${link.slice(0, 200)}`);
            if (form.version !== version || form.device !== keypad.model || form.diagnostics !== report)
                throw new Error(`The link's fields aren't the report's: ${JSON.stringify(form).slice(0, 400)}`);
            await click("Cancel", withText(`${SHEET} .dialog-btns .btn`, "Cancel"));
            await see("the report to close", `!${q(SHEET)}`);
        },
    ],
    [
        "Test this device: a model Studio can't set up answers, its button 1 is pressed and the rest skipped, and the report, its link and its download",
        async () => {
            const {devices, unsupported} = await api("devices");
            const names = [...new Set([...devices, ...unsupported].flatMap((d) => [d.name, d.area]).filter(Boolean))];
            await send("Page.navigate", {url: `${base}#/devices`});
            const card = `a.test-device[href="#/test/${DEMO_UNTESTED}"]`;
            await see("Test this device on its card, under Can't be set up here yet", `${q(`.cant-set-up ${card}`)}`);
            await click("Test this device", q(card));
            // 1. who it is, with its firmware asked
            await see("who it is, with its firmware", `${withText(".test-who dd", "Keypad dimmer (untested)")} && ${withText(".test-who dd", "05 02 1c")}`);
            await click("Next: ask it", withText(".test-who .btn", "Next: ask it"));
            // 2. the questions, each answered
            await click("Ask the questions", withText(".test-ask .btn.primary", "Ask the 19 questions"));
            await see("every question answered", `${withText(".test-ask .btn.primary", "Next: press each button")} && !${q(".test-answer.unanswered")}`);
            await click("Next: press each button", withText(".test-ask .btn.primary", "Next: press each button"));
            // 3. button 1: a tap, a double-tap and a hold, each heard; then buttons 4, 5 and 6 skipped
            for (const [gesture, ends, saw] of [
                ["tap", "button_1_single", ".press-light"],
                ["double", "button_1_double", ".press-nothing"],
                ["hold", "button_1_hold_release", ".press-light"],
            ]) {
                const press = `.press-step[data-button="1"][data-gesture="${gesture}"]`;
                await see(`button 1's ${gesture}`, q(press));
                await click("Start", q(`${press} .press-start`));
                await see(`what button 1's ${gesture} sent`, withText(`${press} .press-heard`, ends));
                await click("what the light did", q(`${press} ${saw}`));
            }
            for (const button of [4, 5, 6]) {
                await see(`button ${button}'s tap`, q(`.press-step[data-button="${button}"][data-gesture="tap"]`));
                await click(`Skip button ${button}`, q(".press-skip"));
            }
            // 4. the report: its fields, with no name of the house's in them, and the link fills the form with them
            await see("the report", q(".test-report textarea.test-presses-text"));
            const field = (c) => evaluate(`${q(`.test-report .${c}`)}?.value`);
            const report = {
                model: await field("test-model"),
                firmware: await field("test-firmware"),
                versions: await field("test-versions"),
                answers: await field("test-answers-text"),
                presses: await field("test-presses-text"),
            };
            const said = (what, where) => {
                if (!report[where].includes(what)) throw new Error(`The report's ${where} doesn't say "${what}":\n${report[where]}`);
            };
            said("C4-KX120", "model");
            said("05 02 1c", "firmware");
            said("Control4 Studio ", "versions");
            said("c4.dmx.led 05 01: status 000", "answers");
            said("Button 1, Tap: button_1_press", "presses");
            said("Button 1, Hold: button_1_press", "presses");
            said("the light did nothing", "presses");
            said("Button 6: skipped", "presses");
            const all = Object.values(report).join("\n");
            const named = names.filter((n) => all.toLowerCase().includes(n.toLowerCase()));
            if (named.length) throw new Error(`The report names the house's ${named.join(", ")}:\n${all}`);
            const link = await evaluate(`${q(".test-report a.test-open")}?.href`);
            const form = Object.fromEntries(new URL(link).searchParams);
            if (!link.startsWith("https://github.com/home-controls/control4-studio/issues/new?") || form.template !== "device_test.yml" || link.length > 8000)
                throw new Error(`Open on GitHub doesn't open the Device test form, or its link is too long (${link.length}): ${link.slice(0, 200)}`);
            for (const [k, v] of Object.entries(report)) if (form[k] !== v) throw new Error(`The link's ${k} isn't the report's: ${form[k]?.slice(0, 200)}`);
            // the download: the same, as a file
            await send("Browser.setDownloadBehavior", {behavior: "allow", downloadPath: downloads});
            await click("Download", q(".test-report a.test-download"));
            const saved = await until("the test to be saved as a file", () =>
                fs.readdirSync(downloads).find((f) => /^control4-device-test-C4-KX120-.*\.json$/.test(f)),
            );
            const file = JSON.parse(fs.readFileSync(path.join(downloads, saved), "utf8"));
            if (file.format !== "control4-studio-device-test" || file.report?.presses !== report.presses || file.presses?.length !== 3)
                throw new Error(`The file saved isn't the test, with its report: ${JSON.stringify(file).slice(0, 400)}`);
            await send("Page.navigate", {url: `${base}#/devices`});
            await see("the device list again", q(card));
        },
    ],
    [
        "the Zigbee2MQTT tab",
        async () => {
            await click("The Zigbee2MQTT tab", q(`nav[aria-label="Pages"] a[href="#/zigbee2mqtt"]`));
            await see("the Zigbee2MQTT instances", `${q("main h1")}?.textContent === "Zigbee2MQTT" && ${q("main table tbody tr")}`);
        },
    ],
];

// a browser that stops answering would be waited on for ever: CI must hear of it
setTimeout(() => {
    failed("the whole run", "Not done after two minutes: the browser has stopped answering.");
    stop().finally(() => process.exit());
}, 120_000).unref();

let failure = null;
try {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Log.enable");
    await send("Network.enable");
    for (const [name, run] of steps) {
        const from = Date.now();
        try {
            await run();
            await quiet();
            // a page that draws nothing has no text: the shell's own tabs don't count
            if (!(await evaluate(`${q("main")}?.innerText.trim()`))) throw new Error("The page is blank.");
            console.log(`ok      ${name} (${took(from)})`);
        } catch (e) {
            // what the browser reported says more than the wait it cut short
            failure = {name, why: problems.length ? problems.join("\n") : e.message};
            break;
        }
    }
} finally {
    await stop();
    fs.rmSync(downloads, {recursive: true, force: true});
}

if (failure) failed(failure.name, failure.why);
else console.log(`The page opens and saves: ${steps.length} steps, ${requests} requests, ${took(started)}.`);
