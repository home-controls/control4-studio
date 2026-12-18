// Report a problem: the server's warnings and errors kept in memory (src/server/server-log.ts), what api/report answers
// (src/server/report.ts) for the demo house, the report's text with the page's part (src/model/problem-report.ts), and
// the GitHub link that files it, cut to fit with the rest handed back.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import type {Inputs} from "../src/model/device-config";
import {
    type IssueFields,
    issueLink,
    LINK_MAX,
    NEW_ISSUE,
    PASTE_THE_REST,
    type PageFacts,
    REPORT_LOG_LINES,
    reportText,
    type ServerReport,
    versionsLine,
} from "../src/model/problem-report";
import {demoSnapshot} from "../src/server/demo";
import {ieeeOf} from "../src/server/inventory";
import {knownNames, serverReport} from "../src/server/report";
import {KEPT_LINES, recentLog} from "../src/server/server-log";

const fixtures: Inputs[] = JSON.parse(fs.readFileSync(path.resolve(__dirname, "fixtures", "c4-device-automations.json"), "utf8"));
const snap = demoSnapshot(fixtures, Date.parse("2026-12-18T12:00:00Z"));

describe("the server's warnings and errors", () => {
    it("are kept, the newest 200, oldest first, each with its time", () => {
        let t = Date.parse("2026-12-18T12:00:00Z");
        const log = recentLog(KEPT_LINES, () => {
            t += 1000;
            return new Date(t);
        });
        for (let i = 1; i <= 250; i++) log.add(i % 2 ? "warn" : "error", `line ${i}`);
        const lines = log.lines();
        expect(lines).toHaveLength(200);
        expect(lines[0]).toEqual({at: "2026-12-18T12:00:51.000Z", level: "warn", text: "line 51"});
        expect(lines.at(-1)).toEqual({at: "2026-12-18T12:04:10.000Z", level: "error", text: "line 250"});
    });

    it("are a copy: what is read doesn't change what is kept", () => {
        const log = recentLog(3);
        log.add("warn", "a");
        log.lines().push({at: "", level: "warn", text: "b"});
        expect(log.lines().map((l) => l.text)).toEqual(["a"]);
    });
});

/** What a report on the demo house answers, with `log` as the server's kept lines. */
const demoReport = (log: ServerReport["log"] = []) =>
    serverReport({
        studio: "0.9.0",
        mode: "demo",
        homeAssistant: undefined,
        snap,
        zigbee2mqtt: {
            instances: [
                {base: "zigbee2mqtt", z2mVersion: "2.14.3", version: "0.5.0", problems: []},
                {base: "zigbee2mqtt_2", z2mVersion: "2.14.3", problems: []},
            ],
            releases: [],
            behind: 0,
        },
        log,
    });

describe("api/report", () => {
    it("knows every device, area, entity and person of the house by name", () => {
        const known = knownNames(snap);
        expect(known.device).toHaveLength(snap.devices.length);
        expect(known.area?.map((a) => a[0])).toEqual(snap.areas.map((a) => a.name));
        expect(known.entity?.length).toBeGreaterThanOrEqual(Object.keys(snap.states).length);
        const withPerson = {...snap, states: {...snap.states, "person.someone": {state: "home", attributes: {friendly_name: "Someone Example"}}}};
        expect(knownNames(withPerson).person).toEqual([["person.someone", "Someone Example", undefined]]);
    });

    it("answers the versions, each Zigbee2MQTT's and its control4-z2m's", () => {
        const r = demoReport();
        expect(r).toMatchObject({studio: "0.9.0", mode: "demo", homeAssistant: null});
        expect(r.zigbee2mqtt).toEqual([
            {zigbee2mqtt: "2.14.3", control4z2m: "0.5.0"},
            {zigbee2mqtt: "2.14.3", control4z2m: null},
        ]);
        expect(versionsLine(r)).toBe("the demo house; Zigbee2MQTT 2.14.3, control4-z2m 0.5.0; Zigbee2MQTT 2.14.3, control4-z2m none");
        expect(versionsLine({...r, mode: "live", homeAssistant: "2026.12.1", zigbee2mqtt: []})).toBe("Home Assistant 2026.12.1");
    });

    it("cleans the log of every name the house has, and of its IEEE addresses", () => {
        const device = snap.devices.find((d) => ieeeOf(d)) ?? snap.devices[0];
        const area = snap.areas[1];
        const at = "2026-12-18T12:00:00.000Z";
        const r = demoReport([{at, level: "error", text: `Control4 Studio: ${device.name} in ${area.name} (${ieeeOf(device)}) failed at 192.0.2.20`}]);
        const text = r.log[0].text;
        expect(text).not.toContain(String(device.name));
        expect(text).not.toContain(area.name);
        expect(text).not.toContain(String(ieeeOf(device)));
        expect(text).toMatch(/^Control4 Studio: device \d+ in area 2 \(0x…[0-9a-f]{4}\) failed at \[ip\]$/);
    });

    it("answers no names, and still answers, without Home Assistant", () => {
        const r = serverReport({studio: "0.9.0", mode: "none", homeAssistant: undefined, snap: undefined, zigbee2mqtt: undefined, log: []});
        expect(r).toEqual({studio: "0.9.0", mode: "none", homeAssistant: null, zigbee2mqtt: [], log: [], names: []});
    });
});

describe("the report's text", () => {
    const page: PageFacts = {page: "a device's page", model: "C4-KC120277", errors: []};

    it("has the versions, the page, the device's model and both logs", () => {
        const at = "2026-12-18T12:00:00.000Z";
        const text = reportText(demoReport([{at, level: "warn", text: "Control4 Studio: GET /api/x answered 404: No such API."}]), {
            ...page,
            failed: "Saving failed: Home Assistant refused",
            errors: [{at, level: "error", text: "TypeError: x is undefined"}],
        });
        expect(text).toBe(
            [
                "Control4 Studio 0.9.0 (demo)",
                "the demo house; Zigbee2MQTT 2.14.3, control4-z2m 0.5.0; Zigbee2MQTT 2.14.3, control4-z2m none",
                "Page: a device's page, C4-KC120277",
                "What failed: Saving failed: Home Assistant refused",
                "",
                "Studio's server, its last 1 warnings and errors:",
                `${at} warn  Control4 Studio: GET /api/x answered 404: No such API.`,
                "",
                "The page, its last 1 errors:",
                `${at} error TypeError: x is undefined`,
            ].join("\n"),
        );
    });

    it("cleans the page's own part with the server's names", () => {
        const name = String(snap.devices[0].name);
        const text = reportText(demoReport(), {...page, failed: `Saving ${name} failed`, errors: [{at: "t", level: "error", text: `${name} at 10.0.0.2`}]});
        expect(text).not.toContain(name);
        expect(text).toContain("What failed: Saving device 1 failed");
        expect(text).toContain("t error device 1 at [ip]");
    });

    it("has the newest of the server's lines, and an error's stack indented under it", () => {
        const log = Array.from({length: 120}, (_, i) => ({at: "t", level: "error" as const, text: `line ${i}\n    at x`}));
        const text = reportText(demoReport(log), page);
        expect(text).toContain(`its last ${REPORT_LOG_LINES} warnings and errors`);
        expect(text).not.toContain("line 69\n");
        expect(text).toContain("t error line 70\n        at x");
    });

    it("says when the server couldn't be asked", () => {
        expect(reportText({error: "HTTP 502"}, page)).toBe(
            "Studio's server couldn't be asked: HTTP 502\nPage: a device's page, C4-KC120277\n\nThe page: no errors.",
        );
    });
});

describe("the link", () => {
    const fields: IssueFields = {version: "0.9.0", ha: "Home Assistant 2026.12.1", device: "C4-KC120277", what: "It broke.", diagnostics: "line one\nline two"};
    const read = (url: string) => Object.fromEntries(new URL(url).searchParams);

    it("opens the bug report form with its fields filled by their ids", () => {
        const {url, rest} = issueLink(fields);
        expect(url.startsWith(`${NEW_ISSUE}?template=bug_report.yml&`)).toBe(true);
        expect(read(url)).toEqual({template: "bug_report.yml", ...fields});
        expect(rest).toBe("");
        // a field left empty isn't sent
        expect(read(issueLink({...fields, device: ""}).url)).not.toHaveProperty("device");
    });

    it("too long is cut at a line's end to fit, ends asking for the rest, and hands the rest back", () => {
        const lines = Array.from({length: 400}, (_, i) => `2026-12-18T12:00:00.000Z warn  Control4 Studio: line ${i} with some words`);
        const diagnostics = lines.join("\n");
        const {url, rest} = issueLink({...fields, diagnostics});
        expect(url.length).toBeLessThanOrEqual(LINK_MAX);
        expect(url.length).toBeGreaterThan(LINK_MAX - 200);
        const sent = read(url).diagnostics;
        expect(sent.endsWith(`\n${PASTE_THE_REST}`)).toBe(true);
        const kept = sent.slice(0, -PASTE_THE_REST.length - 1);
        // whole lines: what was sent and the rest make up the diagnostics again
        expect(`${kept}\n${rest}`).toBe(diagnostics);
        expect(lines).toContain(kept.split("\n").at(-1));
        expect(read(url).what).toBe("It broke.");
    });

    it("fits a long line that has no line's end to cut at, by its letters", () => {
        const diagnostics = "é".repeat(5000);
        const {url, rest} = issueLink({...fields, diagnostics});
        expect(url.length).toBeLessThanOrEqual(LINK_MAX);
        expect(read(url).diagnostics.slice(0, -PASTE_THE_REST.length - 1) + rest).toBe(diagnostics);
    });

    it("cuts what happened too when it can't fit on its own, and the rest starts with what's left of it", () => {
        const what = "w".repeat(9000);
        const {url, rest} = issueLink({...fields, what});
        expect(url.length).toBeLessThanOrEqual(LINK_MAX);
        const sent = read(url);
        expect(sent.diagnostics).toBe(PASTE_THE_REST);
        expect(sent.what + rest.split("\n\n")[0]).toBe(what);
        expect(rest.endsWith(`\n\n${fields.diagnostics}`)).toBe(true);
    });
});
