/**
 * How a device looks on the wall beyond what its automation says: the finish of its plastic and the text engraved on
 * its keycaps. Home Assistant knows neither, so Studio keeps them itself (src/server/appearance.ts), per device. They
 * change only the drawings, never the device or its automation.
 */

/** One finish's colours, as the drawing paints them. */
export interface Finish {
    /** The wall plate, top and bottom of its gradient. */
    plate: [string, string];
    /** A keycap or paddle face: top, middle and bottom of its gradient. */
    cap: [string, string, string];
    /** Outlines and the recess around the keys. */
    line: string;
    opening: string;
    /** The engraved text and the paddle labels. */
    ink: string;
    /** An LED's slit when it is unlit. */
    unlit: string;
    /** Whether the finish is dark (hover and selection marks are drawn light on it). */
    dark: boolean;
}

/** The finishes Control4's Decora-style wall devices come in, lightest first. */
export const FINISHES: Readonly<Record<string, Finish>> = {
    White: {
        plate: ["#fbfaf7", "#ecebe6"],
        cap: ["#ffffff", "#f3f2ee", "#dcd9d2"],
        line: "#cfcbc2",
        opening: "#d9d5cc",
        ink: "#6d6a63",
        unlit: "#b9b5ac",
        dark: false,
    },
    "Snow White": {
        plate: ["#ffffff", "#f1f2f3"],
        cap: ["#ffffff", "#f7f8f9", "#e1e3e5"],
        line: "#d3d6d9",
        opening: "#dfe1e3",
        ink: "#676b70",
        unlit: "#bfc3c7",
        dark: false,
    },
    Ivory: {
        plate: ["#f7f0de", "#e9dfc7"],
        cap: ["#fbf5e6", "#efe6cf", "#d9cdb0"],
        line: "#cfc2a3",
        opening: "#d8ccae",
        ink: "#6f6550",
        unlit: "#bdb092",
        dark: false,
    },
    "Light Almond": {
        plate: ["#f1e8d8", "#e2d7c3"],
        cap: ["#f6eee0", "#e9dfcc", "#d3c6ad"],
        line: "#c9bba0",
        opening: "#d2c5aa",
        ink: "#6b604d",
        unlit: "#b6a98e",
        dark: false,
    },
    Biscuit: {
        plate: ["#ece0c9", "#dccdb1"],
        cap: ["#f1e6d1", "#e3d6bc", "#cbbb9b"],
        line: "#c1af8e",
        opening: "#cbba98",
        ink: "#665a44",
        unlit: "#ad9e80",
        dark: false,
    },
    Aluminum: {
        plate: ["#d9dbdd", "#b4b7ba"],
        cap: ["#e4e6e8", "#c9ccce", "#a7aaad"],
        line: "#9a9da0",
        opening: "#a3a6a9",
        ink: "#45484b",
        unlit: "#8d9093",
        dark: false,
    },
    Brown: {
        plate: ["#5e4838", "#443327"],
        cap: ["#6a5241", "#58432f", "#3e2e22"],
        line: "#33251b",
        opening: "#3a2b20",
        ink: "#d9c8b4",
        unlit: "#2c2018",
        dark: true,
    },
    Black: {
        plate: ["#333336", "#1e1e20"],
        cap: ["#3c3c40", "#2c2c2f", "#1b1b1d"],
        line: "#141416",
        opening: "#161618",
        ink: "#c9c9cc",
        unlit: "#101012",
        dark: true,
    },
};

/** The finish a device is drawn in when none is set. */
export const DEFAULT_FINISH = "White";

/** The finish called `name`, or the default one. */
export function finishOf(name: string | null | undefined): Finish {
    return FINISHES[name && Object.hasOwn(FINISHES, name) ? name : DEFAULT_FINISH];
}

/** The longest engraving Studio keeps: a keycap holds two short lines. */
export const ENGRAVING_MAX = 32;

/** A device's look, as Studio keeps it. */
export interface Appearance {
    finish?: string;
    /** Each button's engraving, by Button number ("1"-"6"). */
    engravings?: Record<string, string>;
}

/** `x` as an Appearance, with anything Studio wouldn't keep left out; null when nothing is left. */
export function cleanAppearance(x: unknown): Appearance | null {
    if (!x || typeof x !== "object") return null;
    const o = x as Record<string, unknown>;
    const out: Appearance = {};
    if (typeof o.finish === "string" && Object.hasOwn(FINISHES, o.finish) && o.finish !== DEFAULT_FINISH) out.finish = o.finish;
    if (o.engravings && typeof o.engravings === "object") {
        const engravings: Record<string, string> = {};
        for (const [k, v] of Object.entries(o.engravings as Record<string, unknown>)) {
            if (!/^[1-6]$/.test(k) || typeof v !== "string") continue;
            const text = v.replace(/\s+/g, " ").trim().slice(0, ENGRAVING_MAX);
            if (text) engravings[k] = text;
        }
        if (Object.keys(engravings).length) out.engravings = engravings;
    }
    return out.finish || out.engravings ? out : null;
}

/**
 * Engraved text as lines that fit a key: upper case, wrapped at spaces into at most `maxLines` lines of `perLine`
 * characters, the last one cut with "…" when the text doesn't fit.
 */
export function wrapEngraving(text: string, perLine: number, maxLines = 2): string[] {
    const words = text.toUpperCase().replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    if (words.length === 0) return [];
    const lines: string[] = [];
    let i = 0;
    while (i < words.length && lines.length < maxLines) {
        let line = words[i++];
        while (i < words.length && `${line} ${words[i]}`.length <= perLine) line += ` ${words[i++]}`;
        lines.push(line);
    }
    const last = lines.length - 1;
    const rest = i < words.length;
    if (lines[last].length > perLine || rest) lines[last] = `${lines[last].slice(0, Math.max(1, perLine - 1)).trimEnd()}…`;
    return lines.map((l, j) => (j < last && l.length > perLine ? `${l.slice(0, perLine - 1)}…` : l));
}
