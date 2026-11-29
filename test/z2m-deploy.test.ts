// Putting a control4-z2m release on a Zigbee2MQTT instance (src/server/z2m-deploy.ts): the planning, judging and
// push / undo sequence, ported from control4-z2m's test/deploy.test.ts, plus first installs. The instances are the
// demo broker's (src/server/z2m-demo.ts), which answer the way Zigbee2MQTT 2.14 does.
import {describe, expect, it} from "vitest";

import {demoBroker, type Quirks} from "../src/server/z2m-demo";
import {buildId, Inbox, judge, plan, pushInstance, rollbackBuild, SAVE_ORDER, SUBSCRIBE_TOPICS, saveRequest, type Target} from "../src/server/z2m-deploy";

const BASE = "zigbee2mqtt";
const OLD = {extension: "// old extension", converter: "// old converter"};
const NEW = {extension: "// new extension", converter: "// new converter", build: buildId("// new extension", "// new converter")};
const OLD_BUILD = buildId(OLD.extension, OLD.converter);
const FAST = {save: 100, proof: 100, rollback: 100, republish: 100, remove: 100};

/** One instance running `files`, read the way an update run reads it: its plan row and an inbox over the broker. */
async function setUp(files: {extension?: string; converter?: string}, quirks: Quirks = {}) {
    const mqtt = demoBroker([{base: BASE, externalJs: true, files: {...files}, quirks}], new Map([[NEW.build, "0.4.2"]]));
    const inbox = new Inbox((t, p) => mqtt.publish(t, p));
    for (const topic of SUBSCRIBE_TOPICS) await mqtt.subscribe(topic, (t, p) => inbox.add(t, p));
    await new Promise((r) => setTimeout(r, 10));
    const target = plan(inbox.retained(), NEW.build).find((x) => x.base === BASE) as Target;
    return {mqtt, inbox, target, files: () => mqtt.instance(BASE).files};
}

async function push(quirks: Quirks = {}, files: {extension?: string; converter?: string} = OLD) {
    const s = await setUp(files, quirks);
    const out = await pushInstance(s.inbox, s.target, NEW, FAST);
    return {out, target: s.target, files: s.files()};
}

describe("updating an instance", () => {
    it("saves the converter, then the extension, proves the build and republishes", async () => {
        const {out, files} = await push();
        expect(out).toMatchObject({base: BASE, before: OLD_BUILD, now: NEW.build, ok: true, result: "updated"});
        expect(files).toEqual({extension: NEW.extension, converter: NEW.converter});
    });

    it("puts back what it ran when the new extension's start() throws, though Zigbee2MQTT answered ok", async () => {
        const {out, files} = await push({startFails: (code) => code === NEW.extension});
        expect(out.ok).toBe(false);
        expect(out.result).toBe("failed (no status with the new build within 0.1 s); put back what it ran before");
        expect(out.now).toBe(OLD_BUILD);
        expect(files).toEqual(OLD);
    });

    it("puts back a converter that fails to import, and never touches the extension", async () => {
        const {out, files} = await push({importFails: (kind, code) => kind === "converter" && code === NEW.converter});
        expect(out.result).toBe("failed (converter save: control4.mjs contains invalid code: boom); put back what it ran before");
        expect(files).toEqual(OLD);
    });

    it("puts back a save nobody answers", async () => {
        let first = true;
        const {out, files} = await push({
            silent: (topic) => {
                if (!topic.endsWith("converter/save") || !first) return false;
                first = false;
                return true;
            },
        });
        expect(out.result).toBe("failed (converter save: no answer within 0.1 s); put back what it ran before");
        expect(files).toEqual(OLD);
    });

    it("puts back a build that reports a problem the instance didn't have", async () => {
        const {out} = await push({problems: (ext) => (ext === NEW.extension ? ["converter_api"] : [])});
        expect(out.result).toBe("failed (new problem: converter_api); put back what it ran before");
    });

    it("doesn't hold a problem the instance already had against the update", async () => {
        const {out, target} = await push({problems: () => ["no_radio"]});
        expect(target.problemsBefore).toEqual(["no_radio"]);
        expect(out).toMatchObject({ok: true, result: "updated"});
    });

    it("says so when undoing it can't be confirmed", async () => {
        const {out} = await push({startFails: () => true});
        expect(out.result).toBe(
            "failed (no status with the new build within 0.1 s); undoing it was NOT confirmed (its status didn't show the old build within 0.1 s): check zigbee2mqtt by hand",
        );
        expect(out.now).toBeNull();
    });

    it("counts an update whose republish nobody answers as done, with a note", async () => {
        const {out} = await push({silent: (topic) => topic.endsWith("control4/republish")});
        expect(out.ok).toBe(true);
        expect(out.result).toBe("updated; Home Assistant may show old entities until Zigbee2MQTT restarts");
    });
});

describe("installing on an instance", () => {
    it("saves both files on one that has neither, and proves the build", async () => {
        const {out, target, files} = await push({}, {});
        expect(target).toMatchObject({action: "install", before: null, kept: {}});
        expect(out).toMatchObject({ok: true, now: NEW.build, result: "installed"});
        expect(files).toEqual({extension: NEW.extension, converter: NEW.converter});
    });

    it("removes both files again when the install can't be proven", async () => {
        const {out, files} = await push({startFails: () => true}, {});
        expect(out.ok).toBe(false);
        expect(out.result).toBe("failed (no status with the new build within 0.1 s); removed the files again");
        expect(files).toEqual({});
    });

    it("puts back a file it had and removes the one it didn't", async () => {
        const {out, target, files} = await push({importFails: (kind, code) => kind === "extension" && code === NEW.extension}, {converter: OLD.converter});
        expect(target).toMatchObject({action: "install", kept: {converter: OLD.converter}});
        expect(out.result).toMatch(/^failed \(extension save: .*invalid code.*\); removed the files again$/);
        expect(files).toEqual({converter: OLD.converter});
    });
});

describe("judging a status", () => {
    it("keeps waiting for another build or a build not known yet", () => {
        expect(judge({build: OLD_BUILD, problems: []}, NEW.build)).toBeUndefined();
        expect(judge({build: null, problems: []}, NEW.build)).toBeUndefined();
        expect(judge(undefined, NEW.build)).toBeUndefined();
    });

    it("accepts the build with no new problem, and names new ones", () => {
        expect(judge({build: NEW.build, problems: []}, NEW.build)).toBe(true);
        expect(judge({build: NEW.build, problems: ["no_radio"]}, NEW.build, ["no_radio"])).toBe(true);
        expect(judge({build: NEW.build, problems: ["converter_api", "ping_hook"]}, NEW.build)).toBe("new problems: converter_api, ping_hook");
    });

    it("puts back the build of the code the instance published, or none on a first install", () => {
        expect(rollbackBuild(OLD)).toBe(OLD_BUILD);
        expect(rollbackBuild({converter: OLD.converter})).toBeNull();
    });

    it("computes the build an instance reports, as control4-z2m's build-id does", () => {
        // control4-z2m: sha256(`${sha256(extension)}:${sha256(converter)}`), first 12 hex digits
        expect(buildId("a", "b")).toMatch(/^[0-9a-f]{12}$/);
        expect(buildId("a", "b")).not.toBe(buildId("b", "a"));
        expect(buildId(Buffer.from("a"), Buffer.from("b"))).toBe(buildId("a", "b"));
    });
});

describe("planning", () => {
    const files = (code: string) =>
        JSON.stringify([
            {name: "other.mjs", code: "// someone else's"},
            {name: "control4.mjs", code},
        ]);
    const info = (externalJs?: boolean) =>
        JSON.stringify({version: "2.14.2", config: {advanced: externalJs === undefined ? {} : {enable_external_js: externalJs}}});
    const retained = new Map<string, string>([
        ["zigbee2mqtt/bridge/state", JSON.stringify({state: "online"})],
        ["z2m_a/bridge/info", info(true)],
        ["z2m_a/bridge/extensions", files(NEW.extension)],
        ["z2m_a/bridge/converters", files(NEW.converter)],
        ["control4/status/z2m_a", JSON.stringify({base: "z2m_a", build: NEW.build, problems: []})],
        ["z2m_b/bridge/info", info()],
        ["z2m_b/bridge/extensions", files(OLD.extension)],
        ["z2m_b/bridge/converters", files(OLD.converter)],
        ["control4/status/z2m_b", JSON.stringify({base: "z2m_b", build: OLD_BUILD, problems: ["no_radio"]})],
        ["z2m_c/bridge/info", info(false)],
        ["z2m_d/bridge/info", info(true)],
        ["z2m_d/bridge/extensions", files(OLD.extension)],
        ["z2m_d/bridge/converters", JSON.stringify([])],
        ["site/floor2/bridge/info", info(true)],
        ["site/floor2/bridge/extensions", files(OLD.extension)],
        ["site/floor2/bridge/converters", files(OLD.converter)],
    ]);
    const rows = plan(retained, NEW.build);
    const row = (base: string) => rows.find((r) => r.base === base) as Target;

    it("finds every instance from its bridge info, sorted by base topic", () => {
        expect(rows.map((r) => r.base)).toEqual(["site/floor2", "z2m_a", "z2m_b", "z2m_c", "z2m_d"]);
    });

    it("skips an instance already on the release", () => {
        expect(row("z2m_a")).toMatchObject({action: "skip", before: NEW.build, reason: "already on this release"});
    });

    it("updates one on another build, keeping its control4.mjs code and problems", () => {
        expect(row("z2m_b")).toMatchObject({action: "push", before: OLD_BUILD, problemsBefore: ["no_radio"], kept: OLD, version: "2.14.2"});
    });

    it("updates one with no status, which undoing can't check by status", () => {
        expect(row("site/floor2")).toMatchObject({action: "push", before: null, statusBefore: undefined, kept: OLD});
    });

    it("only reports one with external JS off", () => {
        expect(row("z2m_c")).toMatchObject({action: "report", reason: expect.stringMatching(/external JS is off/)});
    });

    it("installs on one missing a file, keeping the one it has", () => {
        expect(row("z2m_d")).toMatchObject({action: "install", reason: "no control4-z2m converter file yet", kept: {extension: OLD.extension}});
    });
});

describe("requests", () => {
    it("saves the converter first", () => {
        expect(SAVE_ORDER).toEqual(["converter", "extension"]);
    });

    it("saves control4.mjs on the instance's own bridge topics", () => {
        const r = saveRequest("site/floor2", "extension", "// code", "t1");
        expect(r.topic).toBe("site/floor2/bridge/request/extension/save");
        expect(r.response).toBe("site/floor2/bridge/response/extension/save");
        expect(JSON.parse(r.payload)).toEqual({name: "control4.mjs", code: "// code", transaction: "t1"});
    });
});
