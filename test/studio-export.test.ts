// What Studio keeps, as a file (src/model/studio-export.ts): what is written and read back, a file from a newer Studio
// or an older version, one that isn't Studio's or is damaged, what in a stranger's file is left out, how the file's
// devices are found here (by Zigbee address, then by id), what an import fills and what it replaces, and that the same
// file a second time changes nothing.
import {describe, expect, it} from "vitest";

import {
    EXPORT_FORMAT,
    EXPORT_VERSION,
    type ExportedVersion,
    type HereAlert,
    type HereDevice,
    type ImportPlan,
    type KeptAlert,
    type KeptDevice,
    planImport,
    readExport,
    type StudioExport,
    VERSION_MAX_CHARS,
    writeExport,
} from "../src/model/studio-export";

const NOW = Date.parse("2026-11-29T12:00:00.000Z");
const id = (n: number) => n.toString(16).padStart(32, "0");
const ieee = (n: number) => `0x00124b00${n.toString(16).padStart(8, "0")}`;
/** The time of version `n` of an automation: one a day, version 1 the oldest. */
const at = (n: number) => new Date(Date.parse("2026-03-01T08:00:00.000Z") + n * 86_400_000).toISOString();
const version = (n: number, blueprint = "c4_device", automation = "c4_device_keypad"): ExportedVersion => ({
    at: at(n),
    config: {id: automation, alias: `Version ${n}`, description: "", use_blueprint: {path: `control4/${blueprint}.yaml`, input: {n}}},
});

const keypad: KeptDevice = {
    ieee: ieee(1),
    id: id(1),
    name: "Keypad 1",
    model: "C4-KC120277",
    appearance: {finish: "Black", engravings: {"1": "Hall", "2": "Stairs"}},
    automation: "c4_device_keypad",
    earlier: [version(2), version(1)],
};
const dimmer: KeptDevice = {ieee: ieee(2), id: id(2), name: "Dimmer 2", model: "C4-APD120", appearance: {finish: "Ivory"}, automation: null, earlier: []};
const plain: KeptDevice = {ieee: ieee(3), id: id(3), name: "Switch 3", model: "C4-SW120277", appearance: null, automation: "c4_device_switch", earlier: []};
const remote: KeptDevice = {
    ieee: ieee(4),
    id: id(4),
    name: "Remote",
    model: "C4-SR260",
    appearance: null,
    automation: "c4_remote_remote",
    earlier: [version(5, "c4_remote", "c4_remote_remote")],
};
const alert: KeptAlert = {
    id: "c4_led_alert_door",
    name: "Door open",
    devices: [{ieee: ieee(1), id: id(1), name: "Keypad 1", model: "C4-KC120277"}],
    earlier: [version(7, "c4_kp_led_notify", "c4_led_alert_door")],
};

const house = {devices: [keypad, dimmer, plain], remotes: [remote], alerts: [alert]};
const written = (o: Partial<typeof house> = {}) => writeExport({studio: "0.8.0", now: NOW, ...house, ...o});
const textOf = (file: unknown) => JSON.stringify(file, null, 2);
/** A file read, which the test expects to be read. */
function read(text: string, o: Partial<Parameters<typeof readExport>[1]> = {}): {file: StudioExport; refused: string[]} {
    const r = readExport(text, {now: NOW, ...o});
    if (!r.ok) throw new Error(r.error);
    return {file: r.file, refused: r.refused};
}
const errorOf = (text: string, o: Partial<Parameters<typeof readExport>[1]> = {}) => {
    const r = readExport(text, {now: NOW, ...o});
    return r.ok ? "read" : r.error;
};

/** What is here, as an import finds it. */
const here = (d: KeptDevice, o: Partial<HereDevice> = {}): HereDevice => ({
    ieee: d.ieee,
    id: d.id,
    name: d.name,
    appearance: d.appearance,
    automation: d.automation,
    kept: d.earlier.map((v) => v.at),
    ...o,
});
/** A house with the same devices and nothing kept: the other add-on, just installed. */
const fresh = {
    devices: house.devices.map((d) => here(d, {appearance: null, kept: []})),
    remotes: [here(remote, {kept: []})],
    alerts: [{id: alert.id, name: alert.name, kept: []}] as HereAlert[],
};
const plan = (file: StudioExport, o: Partial<Parameters<typeof planImport>[0]> = {}) => planImport({file, here: fresh, replace: false, keep: 10, ...o});

/** A house after a plan was written to it. */
function applied(before: typeof fresh, p: ImportPlan, keep = 10): typeof fresh {
    const kept = (automation: string | null, times: string[]) =>
        [...times, ...p.versions.filter((v) => v.automation === automation).flatMap((v) => v.add.map((x) => x.at))].sort().reverse().slice(0, keep);
    const device = (d: HereDevice) => ({...d, appearance: p.looks.find((l) => l.id === d.id)?.look ?? d.appearance, kept: kept(d.automation, d.kept)});
    return {devices: before.devices.map(device), remotes: before.remotes.map(device), alerts: before.alerts.map((a) => ({...a, kept: kept(a.id, a.kept)}))};
}

describe("the file", () => {
    it("says what it is, who wrote it and when, and that the automations aren't in it", () => {
        const file = written();
        expect(file).toMatchObject({format: "control4-studio-export", version: 1, studio: "0.8.0", exported: "2026-11-29T12:00:00.000Z"});
        expect(file.about).toContain("The automations themselves are not in this file: they are Home Assistant's");
        expect(Object.keys(file)).toEqual(["format", "version", "studio", "exported", "about", "devices", "remotes", "alerts"]);
    });

    it("names each device by its Zigbee address, Home Assistant's id, its name and model, with what Studio keeps for it", () => {
        const file = written();
        expect(file.devices).toEqual([
            {
                ieee: ieee(1),
                id: id(1),
                name: "Keypad 1",
                model: "C4-KC120277",
                appearance: {finish: "Black", engravings: {"1": "Hall", "2": "Stairs"}},
                automation: "c4_device_keypad",
                earlier: [version(2), version(1)],
            },
            {ieee: ieee(2), id: id(2), name: "Dimmer 2", model: "C4-APD120", appearance: {finish: "Ivory"}},
        ]);
        // a remote has no finish: its earlier versions only; an alert goes by its automation
        expect(file.remotes).toEqual([{ieee: ieee(4), id: id(4), name: "Remote", model: "C4-SR260", automation: "c4_remote_remote", earlier: remote.earlier}]);
        expect(file.alerts).toEqual([alert]);
    });

    it("leaves out a device Studio keeps nothing for, and lists earlier versions newest first", () => {
        expect(written().devices.map((d) => d.name)).not.toContain("Switch 3");
        const file = written({devices: [{...keypad, earlier: [version(1), version(3), version(2)]}], alerts: [{...alert, earlier: []}]});
        expect(file.devices[0].earlier?.map((v) => v.at)).toEqual([at(3), at(2), at(1)]);
        expect(file.alerts).toEqual([]);
    });

    it("reads back as it was written", () => {
        const file = written();
        expect(read(textOf(file))).toEqual({file, refused: []});
        // and a second time round is the same file
        expect(textOf(read(textOf(read(textOf(file)).file)).file)).toBe(textOf(file));
    });
});

describe("a file that isn't this Studio's to read is refused whole", () => {
    it("when it isn't JSON, or isn't Studio's export", () => {
        for (const text of ["", "not json", "{", "<html>"]) expect(errorOf(text), text).toBe("This isn't a Control4 Studio export: it isn't JSON.");
        for (const other of [null, 3, "text", [], {}, {devices: []}, {format: "zigbee2mqtt-backup", version: 1}, [written()]])
            expect(errorOf(JSON.stringify(other)), JSON.stringify(other)).toBe("This isn't a Control4 Studio export: it doesn't say it is one.");
    });

    it("when it doesn't say which version it is", () => {
        for (const v of [undefined, null, "1", 1.5, -1])
            expect(errorOf(textOf({...written(), version: v}))).toBe("This Control4 Studio export doesn't say which version of the file it is.");
    });

    it("when a newer Studio wrote it, in plain words", () => {
        expect(errorOf(textOf({...written(), version: EXPORT_VERSION + 1, studio: "0.9.0"}))).toBe(
            "This export is from a newer Control4 Studio (0.9.0): its file is version 2, and this Studio reads up to version 1. Update Control4 Studio, then import it again.",
        );
        expect(errorOf(textOf({format: EXPORT_FORMAT, version: 40}))).toContain("from a newer Control4 Studio: its file is version 40");
    });

    it("when its lists aren't lists", () => {
        expect(errorOf(textOf({...written(), devices: {}}))).toBe("This export is damaged: its devices aren't a list.");
        expect(errorOf(textOf({...written(), alerts: "none"}))).toBe("This export is damaged: its alerts aren't a list.");
        // a list the file leaves out is an empty one
        expect(read(textOf({format: EXPORT_FORMAT, version: 1})).file).toMatchObject({devices: [], remotes: [], alerts: []});
    });
});

describe("a file from an older version", () => {
    /** A made-up version 0: looks by device id, and no addresses. */
    const older = {format: EXPORT_FORMAT, version: 0, studio: "0.1.0", looks: {[id(1)]: {finish: "Black"}}};
    /** The step up from it, as a version 2 would add one for version 1. */
    const fromZero = (file: Record<string, unknown>) => ({
        ...file,
        devices: Object.entries(file.looks as Record<string, unknown>).map(([device, appearance]) => ({id: device, name: "", model: "", appearance})),
    });

    it("is refused when there is no step up from it: version 1 is the first", () => {
        expect(errorOf(textOf(older))).toBe("This export's file is version 0, which this Control4 Studio can't read.");
    });

    it("is read through each step up to this Studio's version", () => {
        const {file, refused} = read(textOf(older), {upgrades: {0: fromZero}});
        expect(file.version).toBe(1);
        expect(file.devices).toEqual([{ieee: null, id: id(1), name: "", model: "", appearance: {finish: "Black"}}]);
        expect(refused).toEqual([]);
        // two steps: 0 to 1, then 1 to 2
        const steps: number[] = [];
        const step = (n: number) => (f: Record<string, unknown>) => {
            steps.push(n);
            return n === 0 ? fromZero(f) : f;
        };
        expect(read(textOf(older), {current: 2, upgrades: {0: step(0), 1: step(1)}}).file.devices).toHaveLength(1);
        expect(steps).toEqual([0, 1]);
        // and a step missing on the way stops it
        expect(errorOf(textOf(older), {current: 2, upgrades: {1: step(1)}})).toBe("This export's file is version 0, which this Control4 Studio can't read.");
    });

    it("is refused when a step can't read it", () => {
        expect(errorOf(textOf({format: EXPORT_FORMAT, version: 0}), {upgrades: {0: fromZero}})).toBe(
            "This export is damaged: Studio couldn't read it as a version 0 file.",
        );
    });
});

describe("a file is read as if a stranger wrote it", () => {
    const withDevice = (device: unknown) => textOf({...written(), devices: [device], remotes: [], alerts: []});

    it("cleans a look as Studio's own saves are", () => {
        const {file} = read(
            withDevice({
                id: id(1),
                ieee: ieee(1).toUpperCase().replace("0X", "0x"),
                name: "  Keypad\n1  ",
                model: "C4-KC120277",
                appearance: {finish: "Chrome", engravings: {"1": `  Hall   way  ${"x".repeat(60)}`, "7": "Seventh", "2": 5, __proto__: "x"}, extra: true},
                more: {anything: 1},
            }),
        );
        expect(file.devices).toEqual([
            {ieee: ieee(1), id: id(1), name: "Keypad 1", model: "C4-KC120277", appearance: {engravings: {"1": `Hall way ${"x".repeat(23)}`}}},
        ]);
        // the default finish is no finish, and a look with nothing in it is none
        expect(read(withDevice({id: id(1), appearance: {finish: "White"}})).file.devices).toEqual([{ieee: null, id: id(1), name: "", model: ""}]);
    });

    it("leaves out an entry that names no device, and says so", () => {
        const {file, refused} = read(
            textOf({...written(), devices: [{name: "Nameless"}, 5, {id: "not-an-id", ieee: "0x12"}, written().devices[1]], alerts: [{earlier: []}]}),
        );
        expect(file.devices.map((d) => d.name)).toEqual(["Dimmer 2"]);
        expect(refused).toEqual([
            "A device in the file (number 1) has no Zigbee address or Home Assistant id Studio can read: left out.",
            "A device in the file (number 2) has no Zigbee address or Home Assistant id Studio can read: left out.",
            "A device in the file (number 3) has no Zigbee address or Home Assistant id Studio can read: left out.",
            "An LED alert in the file (number 1) has no automation id or name: left out.",
        ]);
    });

    it("keeps only earlier versions with a time Studio writes and a set-up of the right blueprint, and says what it left out", () => {
        const good = version(1);
        const {file, refused} = read(
            withDevice({
                id: id(1),
                name: "Keypad 1",
                earlier: [
                    good,
                    {...version(2), at: "2026-03-03 08:00"},
                    {...version(2), at: "../../etc/passwd"},
                    {...version(2), at: "2026-13-45T08:00:00.000Z"},
                    {...version(2), at: "2027-01-01T00:00:00.000Z"},
                    version(3, "c4_remote"),
                    {at: at(4), config: "text"},
                    {at: at(4), config: {use_blueprint: {path: "control4/c4_device.yaml"}}},
                    {at: at(4), config: {alias: 5, use_blueprint: {path: "control4/c4_device.yaml", input: {}}}},
                    {at: at(4), config: {use_blueprint: {path: "control4/c4_device.yaml", input: {big: "x".repeat(VERSION_MAX_CHARS)}}}},
                    {...version(9), at: good.at},
                    "version",
                ],
            }),
        );
        expect(file.devices[0].earlier).toEqual([good]);
        expect(refused).toEqual([
            "Keypad 1: 3 earlier versions left out (no time Studio can read).",
            "Keypad 1: 1 earlier version left out (dated in the future).",
            "Keypad 1: 4 earlier versions left out (not a c4_device set-up).",
            "Keypad 1: 1 earlier version left out (too large).",
            "Keypad 1: 1 earlier version left out (the same time twice).",
            "Keypad 1: 1 earlier version left out (not a version).",
        ]);
    });

    it("takes a time up to a day ahead (a clock that is off), and each kind's own blueprint only", () => {
        const soon = new Date(NOW + 23 * 3_600_000).toISOString();
        expect(read(withDevice({id: id(1), earlier: [{...version(1), at: soon}]})).file.devices[0].earlier).toHaveLength(1);
        const mixed = [version(1), version(2, "c4_remote"), version(3, "c4_kp_led_notify")];
        const {file} = read(
            textOf({...written(), devices: [{id: id(1), earlier: mixed}], remotes: [{id: id(4), earlier: mixed}], alerts: [{id: "a", earlier: mixed}]}),
        );
        expect(file.devices[0].earlier).toEqual([mixed[0]]);
        expect(file.remotes[0].earlier).toEqual([mixed[1]]);
        expect(file.alerts[0].earlier).toEqual([mixed[2]]);
        // a remote has no finish to keep
        expect(read(textOf({...written(), remotes: [{id: id(4), appearance: {finish: "Black"}}]})).file.remotes).toEqual([
            {ieee: null, id: id(4), name: "", model: ""},
        ]);
    });
});

describe("an import", () => {
    const file = written();

    it("into a house with nothing kept sets every finish and engraving and adds every earlier version", () => {
        const p = plan(file);
        expect(p.summary).toEqual({
            studio: "0.8.0",
            exported: "2026-11-29T12:00:00.000Z",
            replace: false,
            items: [
                {
                    kind: "device",
                    id: id(1),
                    name: "Keypad 1",
                    by: "address",
                    finish: {to: "Black", from: null, change: "set"},
                    engravings: [
                        {button: "1", to: "Hall", from: null, change: "set"},
                        {button: "2", to: "Stairs", from: null, change: "set"},
                    ],
                    versions: {add: 2, here: 0, older: 0, drop: 0, unplaced: 0},
                },
                {kind: "device", id: id(2), name: "Dimmer 2", by: "address", finish: {to: "Ivory", from: null, change: "set"}, engravings: []},
                {kind: "remote", id: id(4), name: "Remote", by: "address", engravings: [], versions: {add: 1, here: 0, older: 0, drop: 0, unplaced: 0}},
                {
                    kind: "alert",
                    id: "c4_led_alert_door",
                    name: "Door open",
                    by: "id",
                    engravings: [],
                    versions: {add: 1, here: 0, older: 0, drop: 0, unplaced: 0},
                },
            ],
            missing: [],
            refused: [],
            changes: 8,
        });
        expect(p.looks).toEqual([
            {id: id(1), look: {finish: "Black", engravings: {"1": "Hall", "2": "Stairs"}}},
            {id: id(2), look: {finish: "Ivory"}},
        ]);
        expect(p.versions).toEqual([
            {automation: "c4_device_keypad", add: [version(2), version(1)]},
            {automation: "c4_remote_remote", add: remote.earlier},
            {automation: "c4_led_alert_door", add: alert.earlier},
        ]);
    });

    it("a second time changes nothing", () => {
        const first = plan(file);
        const after = applied(fresh, first);
        for (const replace of [false, true]) {
            const again = plan(file, {here: after, replace});
            expect([again.summary.changes, again.looks, again.versions]).toEqual([0, [], []]);
            expect(again.summary.items[0]).toMatchObject({
                finish: {change: "same"},
                engravings: [{change: "same"}, {change: "same"}],
                versions: {add: 0, here: 2, older: 0, drop: 0},
            });
        }
    });

    it("finds a device by its Zigbee address after its id changed, and its versions go under the automation it has here", () => {
        // paired again: a new id, and its automation was made again under another id
        const moved = {...fresh, devices: [here(keypad, {id: id(99), appearance: null, automation: "c4_device_keypad_2", kept: []})]};
        const p = plan(file, {here: moved});
        expect(p.summary.items[0]).toMatchObject({id: id(99), by: "address", finish: {change: "set"}, versions: {add: 2}});
        expect(p.looks).toEqual([{id: id(99), look: keypad.appearance}]);
        expect(p.versions[0]).toEqual({automation: "c4_device_keypad_2", add: [version(2), version(1)]});
        // the dimmer isn't in this house at all: listed, left out
        expect(p.summary.missing).toEqual([{kind: "device", name: "Dimmer 2", model: "C4-APD120", ieee: ieee(2), finish: true, engravings: 0, versions: 0}]);
    });

    it("finds a device by Home Assistant's id when its address isn't here, and by address before id", () => {
        // a device the file knows by id only, or whose address there is another
        const byId = plan(
            read(
                textOf({
                    ...file,
                    devices: [
                        {...file.devices[0], ieee: null},
                        {...file.devices[1], ieee: ieee(50)},
                    ],
                }),
            ).file,
        );
        expect(byId.summary.items.slice(0, 2).map((i) => [i.name, i.by])).toEqual([
            ["Keypad 1", "id"],
            ["Dimmer 2", "id"],
        ]);
        // one entry has this house's id for the keypad, another its address: the address wins, whichever comes first
        const crossed = read(
            textOf({
                ...file,
                devices: [
                    {ieee: ieee(60), id: id(1), name: "Old keypad", model: "C4-KC120277", appearance: {finish: "Brown"}},
                    {ieee: ieee(1), id: id(70), name: "Keypad 1", model: "C4-KC120277", appearance: {finish: "Black"}},
                ],
            }),
        ).file;
        const p = plan(crossed);
        expect(p.looks).toEqual([{id: id(1), look: {finish: "Black"}}]);
        expect(p.summary.refused).toEqual(["Old keypad: the file has it twice; the second one is left out."]);
        expect(p.summary.missing).toEqual([]);
    });

    it("lists what isn't in this Home Assistant by name, and leaves it out", () => {
        const p = plan(file, {here: {devices: [], remotes: [], alerts: []}});
        expect(p.summary.items).toEqual([]);
        expect(p.summary.missing).toEqual([
            {kind: "device", name: "Keypad 1", model: "C4-KC120277", ieee: ieee(1), finish: true, engravings: 2, versions: 2},
            {kind: "device", name: "Dimmer 2", model: "C4-APD120", ieee: ieee(2), finish: true, engravings: 0, versions: 0},
            {kind: "remote", name: "Remote", model: "C4-SR260", ieee: ieee(4), finish: false, engravings: 0, versions: 1},
            {kind: "alert", name: "Door open", model: "", ieee: null, finish: false, engravings: 0, versions: 1},
        ]);
        expect([p.summary.changes, p.looks, p.versions]).toEqual([0, [], []]);
        // a wall device's entry never lands on a remote, nor a remote's on a wall device
        const swapped = plan(file, {here: {devices: fresh.remotes, remotes: fresh.devices, alerts: []}});
        expect(swapped.summary.items).toEqual([]);
    });

    it("finds an LED alert by its automation's id, else by its name when one alert here has it", () => {
        const renamed = (alerts: HereAlert[]) => plan(file, {here: {...fresh, alerts}});
        expect(renamed([{id: "c4_led_alert_door", name: "Renamed", kept: []}]).summary.items.at(-1)).toMatchObject({by: "id", name: "Renamed"});
        const byName = renamed([{id: "1700000000000", name: "Door open", kept: []}]);
        expect(byName.summary.items.at(-1)).toMatchObject({by: "name", id: "1700000000000", versions: {add: 1}});
        expect(byName.versions.at(-1)).toEqual({automation: "1700000000000", add: alert.earlier});
        // two alerts here have the name: neither is it
        const two = renamed([
            {id: "a", name: "Door open", kept: []},
            {id: "b", name: "Door open", kept: []},
        ]);
        expect(two.summary.missing).toEqual([{kind: "alert", name: "Door open", model: "", ieee: null, finish: false, engravings: 0, versions: 1}]);
    });

    it("fills what is empty here, and keeps a finish or an engraving that differs", () => {
        const mine = {...fresh, devices: [here(keypad, {appearance: {finish: "Ivory", engravings: {"2": "Landing", "3": "Porch"}}, kept: []})]};
        const p = plan(file, {here: mine});
        expect(p.summary.items[0]).toMatchObject({
            finish: {to: "Black", from: "Ivory", change: "keep"},
            engravings: [
                {button: "1", to: "Hall", from: null, change: "set"},
                {button: "2", to: "Stairs", from: "Landing", change: "keep"},
            ],
        });
        // button 3 isn't in the file: it stays
        expect(p.looks).toEqual([{id: id(1), look: {finish: "Ivory", engravings: {"1": "Hall", "2": "Landing", "3": "Porch"}}}]);
        // and again, the one thing it set is here: nothing to do, with or without the look it kept
        expect(plan(file, {here: applied(mine, p)}).looks).toEqual([]);
    });

    it("replaces what differs only when asked to, and still removes nothing", () => {
        const mine = {...fresh, devices: [here(keypad, {appearance: {finish: "Ivory", engravings: {"2": "Landing", "3": "Porch"}}, kept: []})]};
        const p = plan(file, {here: mine, replace: true});
        expect(p.summary.replace).toBe(true);
        expect(p.summary.items[0]).toMatchObject({
            finish: {to: "Black", from: "Ivory", change: "replace"},
            engravings: [
                {button: "1", change: "set"},
                {button: "2", to: "Stairs", from: "Landing", change: "replace"},
            ],
        });
        expect(p.looks).toEqual([{id: id(1), look: {finish: "Black", engravings: {"1": "Hall", "2": "Stairs", "3": "Porch"}}}]);
        // a device the file has no finish for keeps its own
        const noFinish = read(textOf({...file, devices: [{...file.devices[0], appearance: {engravings: {"1": "Hall"}}}]})).file;
        expect(plan(noFinish, {here: mine, replace: true}).looks[0].look.finish).toBe("Ivory");
        expect(plan(file, {here: applied(mine, p), replace: true}).summary.changes).toBe(0);
    });

    it("adds earlier versions by their time, never twice, and keeps the last ten", () => {
        const many = (from: number, to: number) => Array.from({length: to - from + 1}, (_, i) => version(from + i));
        const fileWith = (versions: ExportedVersion[]) => read(textOf(written({devices: [{...keypad, earlier: versions}], remotes: [], alerts: []}))).file;
        const hereWith = (versions: ExportedVersion[]) => ({...fresh, devices: [here(keypad, {kept: versions.map((v) => v.at)})]});

        // 1-6 here, 4-9 in the file: 7, 8 and 9 are new
        let p = plan(fileWith(many(4, 9)), {here: hereWith(many(1, 6))});
        expect(p.summary.items[0].versions).toEqual({add: 3, here: 3, older: 0, drop: 0, unplaced: 0});
        expect(p.versions[0].add.map((v) => v.at)).toEqual([at(9), at(8), at(7)]);

        // 6-15 here (ten), 1-20 in the file: 16-20 come in, 6-10 make room, 1-5 are older than the ten kept
        const full = hereWith(many(6, 15));
        p = plan(fileWith(many(1, 20)), {here: full});
        expect(p.summary.items[0].versions).toEqual({add: 5, here: 10, older: 5, drop: 5, unplaced: 0});
        expect(p.versions[0].add.map((v) => v.at)).toEqual([at(20), at(19), at(18), at(17), at(16)]);
        const after = applied(full, p);
        expect(after.devices[0].kept).toEqual(
            many(11, 20)
                .map((v) => v.at)
                .reverse(),
        );
        // the same file again: the ten here are the last ten, and nothing older comes back
        p = plan(fileWith(many(1, 20)), {here: after});
        expect([p.summary.items[0].versions, p.versions, p.summary.changes]).toEqual([{add: 0, here: 10, older: 10, drop: 0, unplaced: 0}, [], 0]);

        // a file with only older ones than the ten here adds nothing
        p = plan(fileWith(many(1, 3)), {here: hereWith(many(6, 15))});
        expect(p.summary.items[0].versions).toEqual({add: 0, here: 0, older: 3, drop: 0, unplaced: 0});
    });

    it("leaves out the earlier versions of a device that has no automation here, and says how many", () => {
        const unset = {...fresh, devices: [here(keypad, {appearance: null, automation: null, kept: []})]};
        const p = plan(file, {here: unset});
        expect(p.summary.items[0]).toMatchObject({finish: {change: "set"}, versions: {add: 0, unplaced: 2}});
        expect(p.versions.map((v) => v.automation)).toEqual(["c4_remote_remote", "c4_led_alert_door"]);
    });

    it("carries what the reader left out into what the page shows", () => {
        expect(plan(file, {refused: ["Keypad 1: 1 earlier version left out (too large)."]}).summary.refused).toEqual([
            "Keypad 1: 1 earlier version left out (too large).",
        ]);
    });
});
