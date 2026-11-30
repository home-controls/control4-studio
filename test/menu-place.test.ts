// Where an entity picker's menu opens (src/model/menu-place.ts): from the field's left edge, moved left when it would run
// past the page's right edge, measured inside the page's scrollbar, less the margin the stylesheet keeps.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {MENU_MARGIN, menuShift} from "../src/model/menu-place";

describe("where the entity picker's menu opens", () => {
    const page = {left: 0, clientWidth: 1000};

    it("opens from the field's left edge while it fits inside the page less the margin", () => {
        // a field at 100 px on a page 1000 px wide: a 400 px menu fits
        expect(menuShift(100, 400, page)).toBe(0);
        // the last pixel that fits, and the first that doesn't
        expect(menuShift(1000 - MENU_MARGIN - 400, 400, page)).toBe(0);
        expect(menuShift(1000 - MENU_MARGIN - 399, 400, page)).toBe(-1);
    });

    it("moves left only as far as it takes to fit", () => {
        expect(menuShift(800, 400, page)).toBe(-216);
        expect(800 - 216 + 400).toBe(1000 - MENU_MARGIN);
    });

    it("measures the page inside its scrollbar, so a menu doesn't end under it", () => {
        // a page 1024 px wide with a 15 px scrollbar: 1009 px of it is the page
        const right = 600 + menuShift(600, 400, {left: 0, clientWidth: 1009}) + 400;
        expect(right).toBe(1009 - MENU_MARGIN);
    });

    it("never opens past the page's left edge, where its names would lose their first letters", () => {
        // a phone, 375 px wide: the widest menu (343 px) from a narrow field in the middle fills the page
        const phone = {left: 0, clientWidth: 375};
        expect(140 + menuShift(140, 343, phone)).toBe(MENU_MARGIN);
        // a scrollbar, or a menu wider than the page, takes from the right, not the left
        expect(140 + menuShift(140, 343, {left: 0, clientWidth: 360})).toBe(MENU_MARGIN);
        // beside a sidebar the page starts further in
        expect(400 + menuShift(400, 416, {left: 240, clientWidth: 460})).toBe(240 + MENU_MARGIN + (460 - 2 * MENU_MARGIN - 416));
        // a field already past the margin stays put
        expect(menuShift(8, 343, phone)).toBe(0);
    });

    it("keeps the same margin as the stylesheet's limit on the menu's width", () => {
        const css = fs.readFileSync(path.resolve(__dirname, "..", "web", "src", "style.css"), "utf8");
        expect(css).toContain(`--pick-menu-margin: ${MENU_MARGIN}px;`);
        expect(css).toContain("max-width: min(26rem, calc(100vw - 2 * var(--pick-menu-margin)));");
    });
});
