/**
 * Moving into Studio: what of a device's set-up in other automations its c4_device automation can take over, worked out
 * from what other-automations.ts reads of each. A written-out hold that dims becomes c4_device's hold on those buttons
 * (Smooth when the automation sends Zigbee level moves); one that steps a fan's speed becomes the fan hold; an automation
 * that turns a dimmer's load back on for its smart bulbs becomes "Keep its own load on". The page applies the move as
 * unsaved changes; saving turns the automations it replaces off (none is deleted). An automation that also works another
 * Control4 device's buttons is never turned off by one device's move. What it can't take over is listed with what to do
 * instead. Pure.
 */

import {type DeviceConfig, holdTargets, holdWorks} from "./device-config";
import {asList, bodyOf, buttonWords, listWords, type OtherAutomation, type OtherUse} from "./other-automations";

/** One button's part of a move: hold to dim on, in a style. */
export interface ButtonMove {
    /** Button number, 1-6. */
    n: number;
    /** Its Hold style, when the move sets one ("smooth"). */
    holdStyle?: string;
}

/** An automation a move turns off once it is saved. */
export interface Replaced {
    id: string | null;
    entityId: string;
    alias: string;
}

/** What a device's move into Studio does. */
export interface DeviceMove {
    /** Buttons whose hold the move turns on. */
    buttons: ButtonMove[];
    /** Device-wide inputs it sets (keep_load_on). */
    settings: Record<string, unknown>;
    /** What comes over, from which automation, in words. */
    moved: {automation: string; what: string}[];
    /** The automations it turns off when saved. */
    replaces: Replaced[];
    /** What doesn't come over, and what to do instead. */
    left: {automation: string; what: string}[];
}

/** What a move is worked out from. */
export interface MoveInput {
    /** The automations that use the device (other-automations.ts), and every other automation with its config. */
    uses: readonly OtherUse[];
    others: readonly OtherAutomation[];
    /** The device's set-up now (the editor's model of its c4_device automation). */
    config: DeviceConfig;
    /** Its buttons' names, by Button number. */
    labels: readonly string[];
    /** The loads it drives itself (its own light, switch or fan entities). */
    ownLoads: readonly string[];
    /** Whether each paddle half drives its own load (inventory's paddleDrives); null where there is no setting. */
    paddle: readonly (boolean | null)[];
    /** Own loads of other Control4 devices whose c4_device automation already keeps them on. */
    keptOn: ReadonlySet<string>;
    /** Its entities other than its own loads (other-automations.ts's DeviceRefs.entities): its settings among them. */
    entities: readonly string[];
    /** The other Control4 devices an automation also uses, by the automation's entity id (none when only this one). */
    sharedWith: (automation: string) => readonly string[];
    /** Whether the c4_device blueprint has an input (catalogue.ts), so a move uses only what it can save. */
    has: (input: string) => boolean;
}

/** Every step of an automation's actions that has \`key\`, nested ones (if, choose, repeat, parallel ...) included. */
function stepsWith(x: unknown, key: (step: Record<string, unknown>) => boolean): Record<string, unknown>[] {
    if (Array.isArray(x)) return x.flatMap((y) => stepsWith(y, key));
    if (!x || typeof x !== "object") return [];
    const step = x as Record<string, unknown>;
    const nested = Object.values(step).flatMap((y) => stepsWith(y, key));
    return key(step) ? [step, ...nested] : nested;
}

/**
 * Whether an automation turns one of \`loads\` on: a turn_on step whose target names it, or whose target is a template
 * while one of its variables steps names it (a list of loads, picked from when it runs).
 */
function turnsOn(config: Record<string, unknown>, loads: readonly string[]): boolean {
    const actions = config.actions ?? config.action;
    const names = (text: string) => loads.some((l) => new RegExp(`(^|[^a-z0-9_.])${l.replace(".", "\\.")}($|[^a-z0-9_])`).test(text));
    const listed = names(JSON.stringify(stepsWith(actions, (s) => s.variables !== undefined).map((s) => s.variables)));
    return stepsWith(actions, (s) => /\.turn_on$/.test(String(s.action ?? s.service ?? ""))).some((s) => {
        const target = JSON.stringify([s.target, (s.data as Record<string, unknown> | undefined)?.entity_id, s.entity_id]);
        return names(target) || (target.includes("{{") && listed);
    });
}

/** A written-out hold that dims lights: one that sends level moves or brightness steps. */
const DIMS = /\bbrightness_(?:move(?:_onoff)?|step(?:_pct)?)\b/;

/** The entities a written-out automation's state triggers watch turn off (`to: "off"`). */
function watchedOff(config: Record<string, unknown>): string[] {
    return asList(config.triggers ?? config.trigger).flatMap((raw) => {
        if (!raw || typeof raw !== "object") return [];
        const t = raw as Record<string, unknown>;
        if ((t.trigger ?? t.platform) !== "state" || t.to !== "off") return [];
        return asList(t.entity_id).filter((e): e is string => typeof e === "string");
    });
}

/** The lights a button's hold ramps: its Targets', or every button's for a Room off / Room master button. */
function holdLights(config: DeviceConfig, n: number): string[] {
    return holdTargets(config, n).filter((e) => e.startsWith("light."));
}

/** The fan services, which an automation's text names as fan.<service> beside its fans. */
const FAN_SERVICES = new Set([
    "turn_on",
    "turn_off",
    "toggle",
    "increase_speed",
    "decrease_speed",
    "set_percentage",
    "set_preset_mode",
    "oscillate",
    "set_direction",
]);

/** The fans an automation's text names, its fan services left out. */
function fansIn(body: string): string[] {
    return [...new Set([...body.matchAll(/\bfan\.(\w+)/g)].filter((m) => !FAN_SERVICES.has(m[1])).map((m) => m[0]))].sort();
}

/** The move into Studio for a device, or null when no other automation sets up any of it. */
export function planDeviceMove(o: MoveInput): DeviceMove | null {
    const configs = new Map(o.others.map((a) => [a.entityId, a.config]));
    const move: DeviceMove = {buttons: [], settings: {}, moved: [], replaces: [], left: []};
    const replace = (u: OtherUse) => move.replaces.push({id: u.id, entityId: u.entityId, alias: u.alias});
    for (const u of o.uses) {
        const config = configs.get(u.entityId);
        // a turned-off automation sets nothing up; a blueprint's does what its blueprint says, which isn't read here
        if (!config || u.blueprint !== null || !u.enabled) continue;
        const body = bodyOf(config);
        // one automation working several devices' buttons stays on until it is done with by hand: one device's move
        // turning it off would leave the others' buttons without what it does for them
        const shared = o.sharedWith(u.entityId);
        if (shared.length && u.hears) {
            move.left.push({
                automation: u.alias,
                what: `also works ${listWords([...shared])}: set this up on each of them here, then turn it off`,
            });
            continue;
        }
        // a written-out hold: it hears holds only, on buttons it names
        const fanHold = /\bfan\.(?:increase|decrease)_speed\b/.test(body);
        if (u.hears && u.hears.gestures.length === 1 && u.hears.gestures[0] === "hold" && u.hears.buttons.length && (fanHold || DIMS.test(body))) {
            if (fanHold) {
                if (!o.has("fan_hold_tick")) {
                    move.left.push({automation: u.alias, what: "steps a fan's speed while held, which c4_device's hold can't do yet"});
                    continue;
                }
                // c4_device's hold steps a fan's speed on a button whose Targets are the fans it steps, and no light
                const fans = fansIn(body);
                const ok = u.hears.buttons.filter((n) => {
                    const targets = holdTargets(o.config, n);
                    return holdWorks(o.config, n) === "fan" && fans.length > 0 && fans.every((f) => targets.includes(f));
                });
                const without = u.hears.buttons.filter((n) => !ok.includes(n));
                const pending = ok.filter((n) => !o.config.buttons[n - 1].hold);
                for (const n of pending) move.buttons.push({n});
                if (ok.length)
                    move.moved.push({
                        automation: u.alias,
                        what: `Hold steps the fan's speed on ${buttonWords(ok, o.labels)}${pending.length ? "" : ", set up here already"}`,
                    });
                if (without.length)
                    move.left.push({
                        automation: u.alias,
                        what: `steps a fan's speed while ${buttonWords(without, o.labels)} ${without.length === 1 ? "is" : "are"} held: make that fan ${without.length === 1 ? "its" : "their"} Targets, with no light, first`,
                    });
                else replace(u);
                continue;
            }
            const smooth = /\bbrightness_move(?:_onoff)?\b/.test(body) && o.has("b1_hold_style");
            const ok = u.hears.buttons.filter((n) => holdLights(o.config, n).length > 0);
            const without = u.hears.buttons.filter((n) => !ok.includes(n));
            // a button whose hold is set up here already only needs the automation turned off
            const pending = ok.filter((n) => !(o.config.buttons[n - 1].hold && (!smooth || o.config.buttons[n - 1].holdStyle === "smooth")));
            for (const n of pending) move.buttons.push({n, ...(smooth ? {holdStyle: "smooth"} : {})});
            if (ok.length)
                move.moved.push({
                    automation: u.alias,
                    what: pending.length
                        ? `Hold to dim on ${buttonWords(ok, o.labels)}${smooth ? ", Smooth" : ""}`
                        : `Hold to dim on ${buttonWords(ok, o.labels)} is set up here already`,
                });
            if (without.length)
                move.left.push({
                    automation: u.alias,
                    what: `holds ${buttonWords(without, o.labels)}, which have no lights here to dim: give them Targets first`,
                });
            else replace(u);
            continue;
        }
        // the night on-level a house sets from outside (a dimmer's Default On Brightness): Night dim does that here
        const onLevel = o.entities.filter((e) => /_default_on_brightness$/.test(e) && body.includes(e));
        if (onLevel.length && o.has("night_dim_when") && !u.hears && !u.leds) {
            move.left.push({
                automation: u.alias,
                what: "sets this dimmer's Default On Brightness: set Night dim here (Dim while this is on, its levels), then take that step out of it",
            });
            continue;
        }
        if (u.leds === "sets")
            move.left.push({automation: u.alias, what: "sets its LED colours: set each button's LED watches and colours here, then turn it off"});
        else if (u.leds === "flashes")
            move.left.push({automation: u.alias, what: "flashes its LEDs for an alert: make it an LED alert here, then take its LED steps out"});
        else if (u.hears)
            move.left.push({
                automation: u.alias,
                what: `runs on ${u.hears.gestures.length ? listWords(u.hears.gestures) : "any press"}: set that up on the button here, then turn it off`,
            });
    }
    // an automation that turns this device's own load back on when it goes off: Keep its own load on. It names only
    // the load, so it isn't among the device's uses: every written-out automation is looked at.
    for (const a of o.others) {
        if (a.config.use_blueprint !== undefined || !a.enabled) continue;
        const watched = watchedOff(a.config);
        // it watches this device's load go off, and turns that load (not something else) back on
        const mine = watched.filter((e) => o.ownLoads.includes(e));
        if (!mine.length || !turnsOn(a.config, mine)) continue;
        if (!o.has("keep_load_on")) {
            move.left.push({automation: a.alias, what: "keeps this device's load on, which needs a newer c4_device blueprint"});
            continue;
        }
        if (o.paddle.length && o.paddle.every((x) => x === true)) {
            move.left.push({automation: a.alias, what: "keeps the load on, but the paddle drives it: turn Paddle controls local load off first"});
            continue;
        }
        const already = o.config.settings.keep_load_on === true;
        if (!already) move.settings.keep_load_on = true;
        const rest = watched.filter((e) => !o.ownLoads.includes(e) && !o.keptOn.has(e));
        // set up here already and others still need it: nothing to move
        if (already && rest.length) continue;
        move.moved.push({
            automation: a.alias,
            what: rest.length
                ? `Keep its own load on (it also keeps ${rest.length} other load${rest.length === 1 ? "" : "s"} on, so it stays on until those devices have moved too)`
                : already
                  ? "Keep its own load on is set up here already"
                  : "Keep its own load on",
        });
        if (!rest.length) move.replaces.push({id: a.id, entityId: a.entityId, alias: a.alias});
    }
    if (!move.buttons.length && !Object.keys(move.settings).length && !move.replaces.length && !move.left.length) return null;
    return move;
}

/** A move applied to a set-up: the editor's draft with each moved button's hold on and the moved settings set. */
export function applyMove(config: DeviceConfig, move: DeviceMove): DeviceConfig {
    const next = structuredClone(config);
    for (const b of move.buttons) {
        next.buttons[b.n - 1].hold = true;
        if (b.holdStyle) next.buttons[b.n - 1].holdStyle = b.holdStyle;
    }
    Object.assign(next.settings, move.settings);
    return next;
}
