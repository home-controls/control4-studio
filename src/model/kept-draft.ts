/**
 * A device page's unsaved edits, as the browser keeps them until they are saved or discarded: the edited set-up, what it
 * was edited from, and the move into Studio under way, so saving after coming back still turns off what it replaces. Pure:
 * the page keeps the text.
 */

import type {DeviceConfig} from "./device-config";
import {type DeviceMove, stillMoving} from "./device-move";

interface KeptDraft {
    /** The hash of the automation the edits were made from. */
    baseHash: string;
    config: DeviceConfig;
    moving?: DeviceMove;
}

export function keepDraft(baseHash: string, config: DeviceConfig, moving: DeviceMove | null): string {
    const kept: KeptDraft = {baseHash, config, ...(moving ? {moving} : {})};
    return JSON.stringify(kept);
}

/**
 * The edits a kept text holds for a device as it is now, and its move as far as it still holds (stillMoving). Null when
 * there are none: nothing kept, not readable, made from another version of the automation, or no different from it.
 */
export function keptDraft(
    text: string | null,
    now: {baseHash: string; config: DeviceConfig; move: DeviceMove | null},
): {config: DeviceConfig; moving: DeviceMove | null} | null {
    if (!text) return null;
    let kept: KeptDraft | null;
    try {
        kept = JSON.parse(text);
    } catch {
        return null;
    }
    if (kept?.baseHash !== now.baseHash || JSON.stringify(kept.config) === JSON.stringify(now.config)) return null;
    return {config: kept.config, moving: kept.moving ? stillMoving(kept.moving, now.move) : null};
}
