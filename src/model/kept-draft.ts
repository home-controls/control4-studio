/**
 * A device page's unsaved edits, as the browser keeps them until they are saved or discarded: the edited set-up, what it
 * was edited from, and the move into Studio under way with the automations ticked to turn off, so saving after coming back
 * does what it would have. Pure: the page keeps the text.
 */

import type {DeviceConfig} from "./device-config";
import {type DeviceMove, stillMoving} from "./device-move";

interface KeptDraft {
    /** The hash of the automation the edits were made from. */
    baseHash: string;
    config: DeviceConfig;
    moving?: DeviceMove;
    turnOff?: string[];
}

export function keepDraft(baseHash: string, config: DeviceConfig, moving: DeviceMove | null, turnOff: readonly string[]): string {
    const kept: KeptDraft = {baseHash, config, ...(moving ? {moving, turnOff: ticked(moving, turnOff)} : {})};
    return JSON.stringify(kept);
}

/** Which of the automations a move replaces are ticked to turn off. */
export function ticked(moving: DeviceMove | null, turnOff: readonly string[]): string[] {
    return moving?.replaces.map((a) => a.entityId).filter((e) => turnOff.includes(e)) ?? [];
}

/**
 * The edits a kept text holds for a device as it is now, and its move while it still holds (stillMoving), with what was
 * ticked. Null when there are none: nothing kept, not readable, made from another version of the automation, or no
 * different from it.
 */
export function keptDraft(
    text: string | null,
    now: {baseHash: string; config: DeviceConfig; move: DeviceMove | null},
): {config: DeviceConfig; moving: DeviceMove | null; turnOff: string[]} | null {
    if (!text) return null;
    let kept: KeptDraft | null;
    try {
        kept = JSON.parse(text);
    } catch {
        return null;
    }
    if (kept?.baseHash !== now.baseHash || JSON.stringify(kept.config) === JSON.stringify(now.config)) return null;
    const moving = kept.moving ? stillMoving(kept.moving, now.move) : null;
    return {config: kept.config, moving, turnOff: ticked(moving, kept.turnOff ?? [])};
}
