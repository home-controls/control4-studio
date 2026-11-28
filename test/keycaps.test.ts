// A KC120277's keycaps from its button_layout and button_numbering (src/model/keycaps.ts), and the Button number of
// an event.
import {describe, expect, it} from "vitest";

import {ALL_LAYOUTS, buttonOfEvent, capsOf, layoutText, numberingOf, parsePositions, sharedNumbers} from "../src/model/keycaps";

describe("a KC120277's keycaps", () => {
    it("reads button_layout as control4-z2m does: positions 1-7, any separator, sorted, invalid as none", () => {
        expect(parsePositions("1, 3, 5")).toEqual([1, 3, 5]);
        expect(parsePositions("5 3;1,1")).toEqual([1, 3, 5]);
        expect([parsePositions(""), parsePositions(undefined), parsePositions("0, 2"), parsePositions("1, 8"), parsePositions("a")]).toEqual([
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
        ]);
    });

    it("makes each cap as tall as the gap to the next one", () => {
        expect(capsOf([1, 3, 5], "fitted")?.map((c) => [c.position, c.height, c.button])).toEqual([
            [1, 2, 1],
            [3, 2, 2],
            [5, 2, 3],
        ]);
        expect(capsOf([1, 4], "fitted")?.map((c) => c.height)).toEqual([3, 3]);
    });

    it("puts 6 and 7 side by side as the bottom split pair, over five units of caps", () => {
        expect(capsOf([1, 3, 6, 7], "fitted")?.map((c) => [c.position, c.height, c.row, c.split ?? ""])).toEqual([
            [1, 2, 1, ""],
            [3, 3, 3, ""],
            [6, 1, 6, "left"],
            [7, 1, 6, "right"],
        ]);
    });

    it("refuses a layout no kit makes", () => {
        expect([capsOf([1, 5], "fitted"), capsOf([2, 4], "fitted"), capsOf([1, 4, 7], "fitted")]).toEqual([undefined, undefined, undefined]);
    });

    it("numbers the caps by pairs, slots or fitted, as the extension does", () => {
        const at = (n: "pairs" | "slots" | "fitted") => capsOf([1, 2, 4, 6, 7], n)?.map((c) => c.button);
        expect(at("pairs")).toEqual([1, 1, 2, 3, 4]);
        expect(at("slots")).toEqual([1, 2, 4, 6, 7]);
        expect(at("fitted")).toEqual([1, 2, 3, 4, 5]);
        expect(sharedNumbers(capsOf([1, 2, 4, 6, 7], "pairs") ?? [])).toEqual([1]);
        expect(numberingOf(undefined)).toBe("pairs");
    });

    it("knows the kit's 37 layouts, every one drawable, two to seven buttons", () => {
        expect(ALL_LAYOUTS).toHaveLength(37);
        expect(new Set(ALL_LAYOUTS.map(layoutText)).size).toBe(37);
        for (const l of ALL_LAYOUTS) expect(capsOf(l, "fitted")).toBeDefined();
        expect(Math.min(...ALL_LAYOUTS.map((l) => l.length))).toBe(2);
        expect(Math.max(...ALL_LAYOUTS.map((l) => l.length))).toBe(7);
    });
});

describe("the Button number of an event", () => {
    it("reads names as c4_device does", () => {
        expect(["button_3", "top", "bottom", "medium_low", "off", "outlet_2", "aux_top", 7].map(buttonOfEvent)).toEqual([3, 1, 2, 4, 6, 2, 0, 0]);
    });
});
