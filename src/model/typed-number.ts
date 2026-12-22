/**
 * What the text in a number field stands for while it is typed. Pure: the field keeps the text (web/src/controls.tsx).
 */

/** The number `text` is, when it is one a field from `min` to `max` takes; undefined for one left empty where it may be; else null. */
export function typedNumber(text: string, limits: {min?: number; max?: number; optional?: boolean} = {}): number | undefined | null {
    const t = text.trim();
    if (t === "") return limits.optional ? undefined : null;
    const v = Number(t);
    if (!Number.isFinite(v) || v < (limits.min ?? Number.NEGATIVE_INFINITY) || v > (limits.max ?? Number.POSITIVE_INFINITY)) return null;
    return v;
}
