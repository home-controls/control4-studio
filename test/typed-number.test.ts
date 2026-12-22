// What a number field's text stands for while it is typed (src/model/typed-number.ts): never a value out of its range,
// and never a 0 for a field that was only emptied.
import {describe, expect, it} from "vitest";

import {typedNumber} from "../src/model/typed-number";

describe("a number being typed", () => {
    const percent = {min: 1, max: 100};
    it("is its number within the field's range", () => {
        expect([typedNumber("75", percent), typedNumber(" 1 ", percent), typedNumber("0.5", {min: 0})]).toEqual([75, 1, 0.5]);
        expect(typedNumber("3000")).toBe(3000);
    });
    it("is none out of range, or when it isn't a number yet", () => {
        expect(["0", "101", "-", "1e", "x"].map((t) => typedNumber(t, percent))).toEqual([null, null, null, null, null]);
    });
    it("emptied is no number, not 0; none where it may be left out", () => {
        expect(typedNumber("", percent)).toBeNull();
        expect(typedNumber("", {min: 0})).toBeNull();
        expect(typedNumber(" ", {...percent, optional: true})).toBeUndefined();
    });
});
