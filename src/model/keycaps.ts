/**
 * A KC120277's or KD120's keycaps, from its Zigbee2MQTT options (control4-z2m src/devices/keypad.ts, src/core/constants.ts):
 * `button_layout` lists the fitted buttons' positions from the top, 1-7 ("1, 3, 5"), and `button_numbering` says how
 * a button's wire becomes its Button number. The keypad can't report its kit, so without a layout the editor draws
 * the buttons its automation uses.
 *
 * The plate has six height units. A cap at position p is as tall as the gap to the next fitted position (single,
 * double or triple: 1-3 units). Positions 6 and 7 together are the split up/down pair in the bottom unit, side by
 * side; which half is which wire is not confirmed on a KC120277 (on the SDAPD240, 05 is up and 06 down), so the
 * drawing puts 6 on the left and 7 on the right.
 */

/** How Button numbers follow from wires: pairs (the default), slots, or fitted (the Nth fitted cap from the top). */
export type Numbering = "pairs" | "slots" | "fitted";

/** One keycap. */
export interface Cap {
    /** Its position from the top, 1-7 (its wire is position - 1). */
    position: number;
    /** Height in units: 1, 2 or 3. */
    height: number;
    /** The top unit it starts in, 1-6. */
    row: number;
    /** A half of the bottom split pair. */
    split?: "left" | "right";
    /** Its Button number by the numbering. */
    button: number;
}

/** The numbering option's value: pairs unless it says slots or fitted. */
export function numberingOf(raw: unknown): Numbering {
    return raw === "slots" || raw === "fitted" ? raw : "pairs";
}

/** The positions of a `button_layout` ("1, 3, 5"), sorted; undefined when it is not set or not valid. */
export function parsePositions(raw: unknown): number[] | undefined {
    if (raw === undefined || raw === null || String(raw).trim() === "") return undefined;
    const positions = String(raw)
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map(Number);
    if (!positions.length || positions.some((n) => !Number.isInteger(n) || n < 1 || n > 7)) return undefined;
    return [...new Set(positions)].sort((a, b) => a - b);
}

/** A layout as `button_layout` writes it. */
export const layoutText = (positions: number[]) => positions.join(", ");

/** The Button number of the cap at `position` among `positions`, by the numbering. */
export function buttonAt(position: number, positions: number[], numbering: Numbering): number {
    const wire = position - 1;
    if (numbering === "fitted") return positions.indexOf(position) + 1;
    return numbering === "pairs" ? (wire >> 1) + 1 : wire + 1;
}

/**
 * The caps a layout makes, top to bottom; undefined for a layout no kit can make (a cap taller than three units, an
 * empty top, or position 7 without 6).
 */
export function capsOf(positions: number[], numbering: Numbering): Cap[] | undefined {
    const split = positions.includes(6) && positions.includes(7);
    if (positions.includes(7) && !split) return undefined;
    if (positions[0] !== 1) return undefined;
    const rows = positions.filter((p) => p <= (split ? 5 : 6));
    const caps: Cap[] = [];
    for (const [i, p] of rows.entries()) {
        const end = i + 1 < rows.length ? rows[i + 1] : split ? 6 : 7;
        const height = end - p;
        if (height < 1 || height > 3) return undefined;
        caps.push({position: p, height, row: p, button: buttonAt(p, positions, numbering)});
    }
    if (split) {
        caps.push({position: 6, height: 1, row: 6, split: "left", button: buttonAt(6, positions, numbering)});
        caps.push({position: 7, height: 1, row: 6, split: "right", button: buttonAt(7, positions, numbering)});
    }
    return caps;
}

/** Every layout the button kit can make: 24 of six units, and 13 of five units over the split pair (37). */
export const ALL_LAYOUTS: readonly number[][] = (() => {
    const out: number[][] = [];
    const compose = (units: number, start: number, acc: number[]): void => {
        if (units === 0) {
            out.push(acc);
            return;
        }
        for (const h of [1, 2, 3]) if (h <= units) compose(units - h, start + h, [...acc, start]);
    };
    const six: number[][] = [];
    const five: number[][] = [];
    compose(6, 1, []);
    six.push(...out.splice(0));
    compose(5, 1, []);
    five.push(...out.splice(0).map((p) => [...p, 6, 7]));
    // fewest buttons first: the common kits lead
    return [...six, ...five].sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
})();

/** Button numbers two or more caps share (pairs numbering of single-height caps), which c4_device can't tell apart. */
export function sharedNumbers(caps: Cap[]): number[] {
    const seen = new Map<number, number>();
    for (const c of caps) seen.set(c.button, (seen.get(c.button) ?? 0) + 1);
    return [...seen].filter(([, n]) => n > 1).map(([b]) => b);
}

/** The Button number an event names, as c4_device reads it: a paddle, fan or outlet name, or button_N; 0 for none. */
export function buttonOfEvent(name: unknown): number {
    const named: Record<string, number> = {top: 1, bottom: 2, high: 2, medium_high: 3, medium_low: 4, low: 5, off: 6, outlet_1: 1, outlet_2: 2};
    if (typeof name !== "string") return 0;
    if (named[name]) return named[name];
    const m = /^button_([0-9]+)$/.exec(name);
    return m ? Number(m[1]) : 0;
}
