/**
 * Moving into Studio: what of a device's set-up in other automations its c4_device automation can take over, worked out
 * from what other-automations.ts reads of each. A written-out hold that dims becomes c4_device's hold on those buttons
 * (Smooth when the automation sends Zigbee level moves); one that steps a fan's speed becomes the fan hold; an automation
 * that turns a dimmer's load back on for its smart bulbs becomes "Keep its own load on". The page applies the move as
 * unsaved changes; saving turns off those of the automations it replaces that the user ticked (none is deleted). One is
 * offered only when it is a shape that comes over whole (move-shapes.ts), as far as that can be read; any other is listed
 * with what to do instead. Pure.
 */

import {asList, bodyOf, type Config, triggersOf} from "./automation-steps";
import {type DeviceConfig, holdTargets, holdWorks} from "./device-config";
import {holdShape, keepsOn, setsNumber, worksOn} from "./move-shapes";
import {blueprintOf, buttonWords, type DeviceRefs, listWords, type OtherAutomation, type OtherUse} from "./other-automations";

/** One button's part of a move: hold to dim on, in a style. */
export interface ButtonMove {
    /** Button number, 1-6. */
    n: number;
    /** Its Hold style, when the move sets one ("smooth"). */
    holdStyle?: string;
}

/** An automation a move can turn off once it is saved. */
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
    /** The automations that then have nothing left to do, as far as they can be read: saving turns off those of them that are ticked. */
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
    /** Whether each paddle half (or KD120 button) drives its own load (inventory's paddleDrives); null where there is no setting. */
    paddle: readonly (boolean | null)[];
    /** The own loads c4_device automations already keep on, this device's among them when it does. */
    keptOn: ReadonlySet<string>;
    /** What names it in an automation (other-automations.ts). */
    refs: DeviceRefs;
    /** Whether its c4_device automation runs: not turned off (one it hasn't got yet is made running). */
    runs: boolean;
    /** Whether c4_device's "Keep its own load on" works on its model (profiles.ts). */
    keepsLoad: boolean;
    /** The lights a Zigbee topic a command is sent on works, as far as it is known: none for a topic of no known light. */
    topicLights: (topic: string) => readonly string[];
    /** The other Control4 devices whose buttons an automation also hears, by its entity id (none when only this one's). */
    alsoHeard: (automation: string) => readonly string[];
    /** Whether the c4_device blueprint has an input (catalogue.ts), so a move uses only what it can save. */
    has: (input: string) => boolean;
}

/** The entities a written-out automation's state triggers watch turn off (`to: "off"`, alone or among others). */
function watchedOff(config: Config): string[] {
    return triggersOf(config).flatMap((t) => {
        if ((t.trigger ?? t.platform) !== "state" || !asList(t.to).includes("off")) return [];
        return asList(t.entity_id).filter((e): e is string => typeof e === "string");
    });
}

/** How a thing that doesn't move ends: it is taken out of its automation, which may do other things. */
const THEN = "then take that out of it, or turn it off if that is all it does";

/** The move into Studio for a device, or null when no other automation sets up any of it. */
export function planDeviceMove(o: MoveInput): DeviceMove | null {
    const configs = new Map(o.others.map((a) => [a.entityId, a.config]));
    const move: DeviceMove = {buttons: [], settings: {}, moved: [], replaces: [], left: []};
    const replace = (u: OtherUse) => move.replaces.push({id: u.id, entityId: u.entityId, alias: u.alias});
    for (const u of o.uses) {
        const config = configs.get(u.entityId);
        // a turned-off automation sets nothing up; a blueprint's does what its blueprint says, which isn't read here
        if (!config || u.blueprint !== null || !u.enabled) continue;
        const leave = (what: string) => move.left.push({automation: u.alias, what});
        // one automation working several devices' buttons stays on until it is done with by hand: one device's move
        // turning it off would leave the others' buttons without what it does for them
        const shared = u.hears ? o.alsoHeard(u.entityId) : [];
        if (shared.length) {
            leave(`also works ${listWords([...shared])}: set this up on each of them here, then turn it off`);
            continue;
        }
        const buttons = u.hears?.buttons ?? [];
        const targets = (n: number) => holdTargets(o.config, n);
        const hold = u.hears && holdShape(config, u.hears, o.refs, new Set([...o.refs.entities, ...buttons.flatMap(targets)]));
        if (hold) {
            const fan = hold.does === "fan";
            if (fan && !o.has("fan_hold_tick")) {
                leave("steps a fan's speed while held, which c4_device's hold can't do yet");
                continue;
            }
            // what each button's hold works now, and whether the button's own hold would
            const works = hold.calls.map(({call, buttons: at}) => ({at, ...worksOn(call, config, o.topicLights)}));
            /** Whether what a call works on is what its buttons' Targets are: all of it each button's, or one it picks any of theirs. */
            const isTheirs = (w: (typeof works)[number], e: string) =>
                w.picks ? w.at.some((n) => targets(n).includes(e)) : w.at.every((n) => targets(n).includes(e));
            if (works.some((w) => w.on === undefined)) {
                leave(`${fan ? "steps a fan's speed" : "dims lights"} on a hold, which can't be read here: set the button's Targets and hold here, ${THEN}`);
                continue;
            }
            const elsewhere = [...new Set(works.flatMap((w) => (w.on ?? []).filter((e) => !isTheirs(w, e))))];
            if (!fan && elsewhere.length) {
                leave(
                    `dims ${listWords(elsewhere)} on a hold of a button whose Targets here don't include ${elsewhere.length === 1 ? "it" : "them"}: make that the same first`,
                );
                continue;
            }
            // a paddle half that drives its own load has no hold here: the load ramps itself
            const drives = buttons.filter((n) => o.paddle[n - 1] === true);
            if (drives.length) {
                leave(
                    `holds ${buttonWords(drives, o.labels)}, ${drives.length === 1 ? "which drives" : "which drive"} its own load: a hold does nothing else here`,
                );
                continue;
            }
            // c4_device's hold steps a fan's speed on a button whose Targets are the fans it steps, and no light
            const ok = buttons.filter(
                (n) =>
                    holdWorks(o.config, n) === (fan ? "fan" : "lights") &&
                    !works.some((w) => !w.picks && w.at.includes(n) && w.on?.some((e) => !targets(n).includes(e))),
            );
            const without = buttons.filter((n) => !ok.includes(n));
            const smooth = !fan && /\bbrightness_move(?:_onoff)?\b/.test(bodyOf(config)) && o.has("b1_hold_style");
            // a button whose hold is set up here already only needs the automation turned off
            const pending = ok.filter((n) => !(o.config.buttons[n - 1].hold && (!smooth || o.config.buttons[n - 1].holdStyle === "smooth")));
            const one = without.length === 1;
            // none of it moves while it has to stay on: a button would have both holds
            if (without.length && fan)
                leave(
                    `steps a fan's speed while ${buttonWords(without, o.labels)} ${one ? "is" : "are"} held: make that fan ${one ? "its" : "their"} Targets, with no light, first`,
                );
            else if (without.length)
                leave(
                    `holds ${buttonWords(without, o.labels)}, which ${one ? "has" : "have"} no lights here to dim: give ${one ? "it" : "them"} Targets first`,
                );
            else {
                for (const n of pending) move.buttons.push({n, ...(smooth ? {holdStyle: "smooth"} : {})});
                const on = `${fan ? "Hold steps the fan's speed" : "Hold to dim"} on ${buttonWords(ok, o.labels)}`;
                move.moved.push({automation: u.alias, what: pending.length ? `${on}${smooth ? ", Smooth" : ""}` : `${on}, set up here already`});
                replace(u);
            }
            continue;
        }
        // what it does here that Studio can do instead, each on its own
        // the night on-level a house sets from outside (a dimmer's Default On Brightness): Night dim does that here
        if (o.has("night_dim_when") && o.refs.entities.some((e) => /^number\..*_default_on_brightness$/.test(e) && setsNumber(config, e)))
            leave(`sets this dimmer's Default On Brightness: set Night dim here (Dim while this is on, its levels), ${THEN}`);
        if (u.leds === "sets") leave(`sets its LEDs: set its LED look here (what each button's LED watches, its colours and night look), ${THEN}`);
        if (u.leds === "flashes") leave(`flashes its LEDs for an alert: make it an LED alert here, ${THEN}`);
        if (u.hears) leave(`runs on ${u.hears.gestures.length ? listWords(u.hears.gestures) : "any press"}: set that up on its button here, ${THEN}`);
    }
    // an automation that turns this device's own load back on when it goes off: Keep its own load on. It names only
    // the load, so it isn't among the device's uses: every written-out automation is looked at.
    for (const a of o.others) {
        if (blueprintOf(a) !== null || !a.enabled) continue;
        const watched = watchedOff(a.config);
        // it watches this device's load go off, and turns that load (not something else) back on
        const mine = watched.filter((e) => o.ownLoads.includes(e));
        const keeps = mine.length && o.keepsLoad ? keepsOn(a.config, mine, watched) : null;
        if (!keeps) continue;
        const already = o.config.settings.keep_load_on === true;
        if (keeps !== "only") {
            // set up here already, or not offered by this blueprint: nothing to do about it here
            if (already || !o.has("keep_load_on")) continue;
            move.left.push({
                automation: a.alias,
                what:
                    keeps === "more"
                        ? `turns this device's load back on, and does more or only sometimes: turn Keep its own load on on here, ${THEN}`
                        : `turns something on when this device's load goes off, which can't be read here: if it is that load, turn Keep its own load on on here, ${THEN}`,
            });
            continue;
        }
        if (!o.has("keep_load_on")) {
            move.left.push({automation: a.alias, what: "keeps this device's load on, which needs a newer c4_device blueprint"});
            continue;
        }
        // c4_device keeps it on only while the paddle is known not to drive it
        if (!o.paddle.length || !o.paddle.every((x) => x === false)) {
            move.left.push({
                automation: a.alias,
                what: "keeps the load on, which Keep its own load on does only while the paddle doesn't drive it: set that first (Paddle controls local load off, or both halves event_only)",
            });
            continue;
        }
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
    // a turned-off c4_device automation does none of it
    if (!o.runs && (move.moved.length || move.replaces.length)) {
        const left = move.moved.map((m) => ({...m, what: `${m.what}: moves once this device's automation is on`}));
        return {buttons: [], settings: {}, moved: [], replaces: [], left: [...left, ...move.left]};
    }
    if (!move.buttons.length && !Object.keys(move.settings).length && !move.replaces.length && !move.left.length) return null;
    return move;
}

/**
 * A move under way, when its device is read again: as it is while the plan still is, else null: what it changed stays, as
 * edits, and turns nothing off. An automation it replaces may have been turned off, deleted or changed meanwhile, and then
 * the move offered anew says what it would do now.
 */
export function stillMoving(kept: DeviceMove, now: DeviceMove | null): DeviceMove | null {
    const does = (m: DeviceMove) => JSON.stringify([m.buttons, m.settings, m.moved, m.replaces]);
    return now && does(kept) === does(now) ? kept : null;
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
