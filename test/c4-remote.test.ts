import {describe, expect, it} from "vitest";
import {c4RemoteBlueprint} from "./c4-device/blueprint";
import {haEnvironment, renderValue} from "./c4-device/engine";
import {anyAction, type C4Remote, c4Remote, type Model} from "./c4-remote";
import {actionsOf} from "./contract";

const MODELS: Model[] = ["C4-SR250B", "C4-SR260"];
type Preset = "apple_tv" | "android_tv" | "roku";
const PRESETS: Preset[] = ["apple_tv", "android_tv", "roku"];

/** The SR260's names for the three keys c4_remote names its own way. */
const SR260_NAMES: Record<string, string> = {rewind: "reverse", fast_forward: "forward", mute: "volume_mute"};
/** A key, by c4_remote's name, as `model` names it. */
const named = (model: Model, key: string) => (model === "C4-SR260" ? (SR260_NAMES[key] ?? key) : key);
/** The keys a remote has, by c4_remote's names. */
const keysOf = (model: Model) =>
    actionsOf(model)
        .filter((a) => a.endsWith("_press"))
        .map((a) => a.slice(0, -"_press".length))
        .map((k) => Object.entries(SR260_NAMES).find(([, n]) => n === k)?.[0] ?? k);
const ALL_KEYS = [...new Set(MODELS.flatMap(keysOf))].sort();

/** The keys that repeat while held (settled on #28): navigation and volume only. */
const REPEATS = ["up", "down", "left", "right", "volume_up", "volume_down", "channel_up", "channel_down", "page_up", "page_down", "rewind", "fast_forward"];

/** docs/guides/sr260-media-player.md, "Command strings": each preset's command for a key; a key left out sends nothing. */
const GUIDE: Record<string, Partial<Record<Preset, string>>> = {
    up: {apple_tv: "up", android_tv: "DPAD_UP", roku: "Up"},
    down: {apple_tv: "down", android_tv: "DPAD_DOWN", roku: "Down"},
    left: {apple_tv: "left", android_tv: "DPAD_LEFT", roku: "Left"},
    right: {apple_tv: "right", android_tv: "DPAD_RIGHT", roku: "Right"},
    select: {apple_tv: "select", android_tv: "DPAD_CENTER", roku: "Select"},
    play: {apple_tv: "play", android_tv: "MEDIA_PLAY", roku: "Play"},
    pause: {apple_tv: "pause", android_tv: "MEDIA_PAUSE", roku: "Play"},
    stop: {apple_tv: "stop", android_tv: "MEDIA_STOP"},
    skip_forward: {apple_tv: "next", android_tv: "MEDIA_NEXT"},
    skip_back: {apple_tv: "previous", android_tv: "MEDIA_PREVIOUS"},
    rewind: {apple_tv: "skip_backward", android_tv: "MEDIA_REWIND", roku: "Rev"},
    fast_forward: {apple_tv: "skip_forward", android_tv: "MEDIA_FAST_FORWARD", roku: "Fwd"},
    cancel: {apple_tv: "menu", android_tv: "BACK", roku: "Back"},
    control4: {apple_tv: "home", android_tv: "HOME", roku: "Home"},
    menu: {apple_tv: "top_menu", android_tv: "MENU"},
    info: {android_tv: "INFO", roku: "Info"},
    channel_up: {apple_tv: "channel_up", android_tv: "CHANNEL_UP", roku: "ChannelUp"},
    channel_down: {apple_tv: "channel_down", android_tv: "CHANNEL_DOWN", roku: "ChannelDown"},
    red: {android_tv: "PROG_RED"},
    green: {android_tv: "PROG_GREEN"},
    yellow: {android_tv: "PROG_YELLOW"},
    blue: {android_tv: "PROG_BLUE"},
    // The SR260 media player's Roku defaults for * and #.
    star: {roku: "Lit_*"},
    hash: {roku: "Lit_#"},
    ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => [`digit_${n}`, {android_tv: String(n), roku: `Lit_${n}`}])),
};

const NAV = "remote.player";
const PLAYER = "media_player.player";
const TV = "media_player.tv";
const send = (command: string, entity = NAV) => ({action: "remote.send_command", target: {entity_id: entity}, data: {command: [command]}});
const call = (action: string, entity: string, data?: Record<string, unknown>) => ({action, target: {entity_id: entity}, ...(data ? {data} : {})});

/** A remote set up with `preset` and the player's remote entity. */
const withPreset = (preset: string, model: Model = "C4-SR260", extra: Record<string, unknown> = {}) =>
    c4Remote({model, inputs: {preset, remote_target: NAV, ...extra}});

describe("c4_remote", () => {
    it("has a command and an action for every key of the SR250 and the SR260, and for no other key", () => {
        const inputs = [...c4RemoteBlueprint().inputs.keys()];
        const withCommand = inputs.filter((n) => n.endsWith("_command")).map((n) => n.slice(0, -"_command".length));
        const withAction = inputs.filter((n) => n.endsWith("_action")).map((n) => n.slice(0, -"_action".length));
        expect(withCommand.sort()).toEqual(ALL_KEYS);
        expect(withAction.sort()).toEqual(ALL_KEYS);
        expect(ALL_KEYS).toHaveLength(50);
        expect(keysOf("C4-SR250B")).toHaveLength(47);
        expect(keysOf("C4-SR260")).toHaveLength(50);
    });

    it("offers both remotes in its picker, by the model_id Home Assistant shows", () => {
        expect(c4RemoteBlueprint().inputs.get("remote")?.models).toEqual(["C4-SR250B", "C4-SR260"]);
    });

    it("does nothing until it is set up: the Custom preset, no entities", () => {
        for (const model of MODELS) {
            const r = c4Remote({model});
            for (const key of keysOf(model)) expect(r.press(named(model, key)), `${model} ${key}`).toEqual([]);
        }
    });

    it("reads no key, and leaves no warning in the log, from a change that has no button", () => {
        const {key, renamed} = c4RemoteBlueprint().automation.variables as Record<string, unknown>;
        // Home Assistant logs a warning when a template uses an attribute that isn't there; a strict engine refuses it.
        const env = haEnvironment();
        env.undefinedBehavior = "strict";
        const keyOf = (attributes: Record<string, unknown>) =>
            renderValue(env, key, {renamed, trigger: {to_state: {entity_id: PLAYER, state: "playing", attributes}}}, "variable", "key");
        expect(keyOf({app_name: "YouTube"})).toBe("");
        expect(keyOf({button: "reverse"})).toBe("rewind");
    });

    describe("presets", () => {
        const cases = PRESETS.flatMap((preset) => ALL_KEYS.map((key) => [preset, key] as const));

        it.each(cases)("%s: %s sends the guide's command, or nothing", (preset, key) => {
            for (const model of MODELS.filter((m) => keysOf(m).includes(key))) {
                const want = GUIDE[key]?.[preset];
                // The volume keys go to the volume player, which these remotes don't have.
                expect(withPreset(preset, model).press(named(model, key)), model).toEqual(want ? [send(want)] : []);
            }
        });

        it("sends digits as text, as remote.send_command takes them", () => {
            expect(withPreset("android_tv").press("digit_7")).toEqual([send("7")]);
            expect(withPreset("roku").press("digit_0")).toEqual([send("Lit_0")]);
        });

        it("a command typed in replaces the preset's", () => {
            const r = c4Remote({inputs: {preset: "apple_tv", remote_target: NAV}, keys: {select: {command: "OK"}, guide: {command: "guide"}}});
            expect(r.press("select")).toEqual([send("OK")]);
            expect(r.press("guide")).toEqual([send("guide")]);
            expect(r.press("up")).toEqual([send("up")]);
        });

        it("a command typed in that looks like a number is still sent as text", () => {
            const r = c4Remote({inputs: {remote_target: NAV}, keys: {digit_1: {command: "1"}, star: {command: "007"}}});
            expect(r.press("digit_1")).toEqual([send("1")]);
            expect(r.press("star")).toEqual([send("007")]);
        });

        it("none sends nothing, where the preset has a command too", () => {
            const r = c4Remote({inputs: {preset: "roku", remote_target: NAV}, keys: {select: {command: "none"}, up: {command: "None"}}});
            expect(r.press("select")).toEqual([]);
            expect(r.press("up")).toEqual([]);
            expect(r.press("down")).toEqual([send("Down")]);
        });

        it("Custom sends only the commands typed in", () => {
            const r = c4Remote({inputs: {preset: "custom", remote_target: NAV}, keys: {up: {command: "KEY_UP"}}});
            expect(r.press("up")).toEqual([send("KEY_UP")]);
            expect(r.press("down")).toEqual([]);
        });

        it("with no remote entity, no command is sent", () => {
            const r = c4Remote({inputs: {preset: "apple_tv"}, keys: {guide: {command: "guide"}}});
            expect(r.press("up")).toEqual([]);
            expect(r.press("guide")).toEqual([]);
        });
    });

    describe("actions", () => {
        const watch = [{action: "script.turn_on", target: {entity_id: "script.watch_tv"}}];

        it("a key's action runs instead of its command", () => {
            const r = c4Remote({inputs: {preset: "apple_tv", remote_target: NAV}, keys: {select: {action: anyAction}, watch: {action: watch}}});
            expect(r.press("select")).toEqual(anyAction);
            expect(r.press("watch")).toEqual(watch);
            expect(r.press("up")).toEqual([send("up")]);
        });

        it("runs once per press, never on a held key's repeats, on a key that repeats too", () => {
            const r = c4Remote({inputs: {preset: "apple_tv", remote_target: NAV}, keys: {up: {action: anyAction}, watch: {action: watch}}});
            expect(r.press("up")).toEqual(anyAction);
            expect(r.hold("up")).toEqual([]);
            expect(r.hold("watch")).toEqual([]);
        });

        it("on a volume key, instead of the volume player", () => {
            const r = c4Remote({inputs: {volume_target: TV}, keys: {volume_up: {action: anyAction}}});
            expect(r.press("volume_up")).toEqual(anyAction);
            expect(r.press("volume_down")).toEqual([call("media_player.volume_down", TV)]);
        });

        it("I, II and III are the SR260's", () => {
            const keys = {i: {action: anyAction}, ii: {action: anyAction}, iii: {action: anyAction}};
            const r = c4Remote({keys});
            for (const key of ["i", "ii", "iii"]) expect(r.press(key)).toEqual(anyAction);
            expect(() => c4Remote({model: "C4-SR250B", keys}).press("i")).toThrow(/never sends 'i_press'/);
        });
    });

    describe("held keys", () => {
        /** A remote on which every key sends its own command. */
        const everyKey = (model: Model) =>
            c4Remote({model, inputs: {remote_target: NAV}, keys: Object.fromEntries(ALL_KEYS.map((k) => [k, {command: `CMD_${k}`}]))});

        it.each(ALL_KEYS)("%s: a press sends once, a held key's repeats only if it is a navigation or volume key", (key) => {
            for (const model of MODELS.filter((m) => keysOf(m).includes(key))) {
                const r = everyKey(model);
                expect(r.press(named(model, key)), model).toEqual([send(`CMD_${key}`)]);
                expect(r.hold(named(model, key)), model).toEqual(REPEATS.includes(key) ? [send(`CMD_${key}`)] : []);
                expect(r.release(named(model, key)), model).toEqual([]);
            }
        });
    });

    describe("volume", () => {
        it("Volume up and down go to the volume player, and repeat while held", () => {
            const r = c4Remote({inputs: {volume_target: TV}});
            expect(r.press("volume_up")).toEqual([call("media_player.volume_up", TV)]);
            expect(r.hold("volume_up")).toEqual([call("media_player.volume_up", TV)]);
            expect(r.press("volume_down")).toEqual([call("media_player.volume_down", TV)]);
            expect(r.hold("volume_down")).toEqual([call("media_player.volume_down", TV)]);
        });

        it("Mute toggles a player that can mute (feature 8), once per press", () => {
            const unmuted = c4Remote({
                inputs: {volume_target: TV},
                states: {[TV]: {state: "on", attributes: {supported_features: 8 | 4, is_volume_muted: false}}},
            });
            expect(unmuted.press("volume_mute")).toEqual([call("media_player.volume_mute", TV, {is_volume_muted: true})]);
            expect(unmuted.hold("volume_mute")).toEqual([]);
            const muted = c4Remote({inputs: {volume_target: TV}, states: {[TV]: {state: "on", attributes: {supported_features: 8, is_volume_muted: true}}}});
            expect(muted.press("volume_mute")).toEqual([call("media_player.volume_mute", TV, {is_volume_muted: false})]);
        });

        it("Mute sends nothing to a player that can't mute: Home Assistant would refuse it", () => {
            const r = c4Remote({inputs: {volume_target: TV}, states: {[TV]: 4 | 16 | 1024}});
            expect(r.press("volume_mute")).toEqual([]);
        });

        it("the SR250's mute is the SR260's volume_mute", () => {
            const r = c4Remote({model: "C4-SR250B", inputs: {volume_target: TV}, states: {[TV]: 8}});
            expect(r.press("mute")).toEqual([call("media_player.volume_mute", TV, {is_volume_muted: true})]);
        });

        it("a volume key with a command sends it to the remote entity instead; none sends nothing", () => {
            const r = c4Remote({inputs: {remote_target: NAV, volume_target: TV}, keys: {volume_up: {command: "VOLUME_UP"}, volume_down: {command: "none"}}});
            expect(r.press("volume_up")).toEqual([send("VOLUME_UP")]);
            expect(r.hold("volume_up")).toEqual([send("VOLUME_UP")]);
            expect(r.press("volume_down")).toEqual([]);
        });

        it("with no volume player, the volume keys send nothing", () => {
            const r = c4Remote({inputs: {preset: "apple_tv", remote_target: NAV}, states: {}});
            expect(r.press("volume_up")).toEqual([]);
            expect(r.press("volume_mute")).toEqual([]);
        });
    });

    describe("transport keys on the media player", () => {
        const r = () => withPreset("apple_tv", "C4-SR260", {transport: "media_player", transport_player: PLAYER});

        it.each([
            ["play", "media_player.media_play"],
            ["pause", "media_player.media_pause"],
            ["stop", "media_player.media_stop"],
            ["skip_back", "media_player.media_previous_track"],
            ["skip_forward", "media_player.media_next_track"],
        ])("%s runs %s on the media player, once per press", (key, action) => {
            expect(r().press(key)).toEqual([call(action, PLAYER)]);
            expect(r().hold(key)).toEqual([]);
        });

        it("Rewind and Fast forward still send the preset's commands", () => {
            expect(r().press("reverse")).toEqual([send("skip_backward")]);
            expect(r().press("forward")).toEqual([send("skip_forward")]);
        });

        it("a transport key's own command goes to the remote entity instead; none sends nothing", () => {
            const t = c4Remote({
                inputs: {transport: "media_player", transport_player: PLAYER, remote_target: NAV},
                keys: {play: {command: "PLAY"}, stop: {command: "none"}},
            });
            expect(t.press("play")).toEqual([send("PLAY")]);
            expect(t.press("stop")).toEqual([]);
            expect(t.press("pause")).toEqual([call("media_player.media_pause", PLAYER)]);
        });

        it("with no media player, they send nothing", () => {
            const t = withPreset("apple_tv", "C4-SR260", {transport: "media_player"});
            expect(t.press("play")).toEqual([]);
        });
    });

    describe("what the remote sends (the contract's recorded runs)", () => {
        const stepCalls = (r: C4Remote, name: string) => r.play(name).map((s) => s.calls);

        it("SR250: Volume up pressed, held and let go; another remote's key starts nothing", () => {
            const r = c4Remote({model: "C4-SR250B", inputs: {volume_target: TV}});
            const up = call("media_player.volume_up", TV);
            expect(stepCalls(r, "sr250_key_press_hold_release")).toEqual([[up], [up], [], []]);
            // The let-go and the other remote's key start no run at all.
            expect(r.play("sr250_key_press_hold_release").map((s) => s.runs.length)).toEqual([1, 1, 0, 0]);
        });

        it("SR260: Select, then a wake, which starts nothing", () => {
            const r = withPreset("apple_tv");
            expect(stepCalls(r, "sr260_key_press_and_wake")).toEqual([[send("select")], []]);
            expect(r.play("sr260_key_press_and_wake")[1].runs).toEqual([]);
        });

        it("names the key the way the remote does, then by c4_remote's name", () => {
            const r = withPreset("apple_tv");
            const [run] = r.runs(r.payload("reverse_press"));
            expect(run.variables).toMatchObject({key: "rewind", is_hold: false, repeats: true, command: "skip_backward"});
            const [held] = r.runs(r.payload("reverse_hold"));
            expect(held).toMatchObject({trigger: "hold", passes: true});
            const [select] = r.runs(r.payload("select_hold"));
            expect(select).toMatchObject({trigger: "hold", passes: false});
        });
    });
});
