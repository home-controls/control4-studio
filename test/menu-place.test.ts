// Where an entity picker's menu opens (src/model/menu-place.ts): from the field's left edge unless it would run past the
// page's right edge, measured inside the page's scrollbar, less the margin the stylesheet keeps.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {MENU_MARGIN, menuFlips, pageRight} from "../src/model/menu-place";

describe("where the entity picker's menu opens", () => {
    it("opens from the field's left edge while it fits inside the page less the margin", () => {
        // a field at 100 px on a page whose right edge is at 1000 px: a 400 px menu fits
        expect(menuFlips(100, 400, 1000)).toBe(false);
        // the last pixel that fits, and the first that doesn't
        expect(menuFlips(1000 - MENU_MARGIN - 400, 400, 1000)).toBe(false);
        expect(menuFlips(1000 - MENU_MARGIN - 399, 400, 1000)).toBe(true);
    });

    it("measures the page inside its scrollbar, so a menu ending under the scrollbar opens the other way", () => {
        // a page 1024 px wide with a 15 px scrollbar: 1009 px of it is the page
        const right = pageRight({left: 0, clientWidth: 1009});
        expect(right).toBe(1009);
        // this menu would end at 1000: past 1009 - 16, so it opens from the field's right edge
        expect(menuFlips(600, 400, right)).toBe(true);
        // against the outer edge (1024) it wouldn't have
        expect(menuFlips(600, 400, 1024)).toBe(false);
    });

    it("keeps the same margin as the stylesheet's limit on the menu's width", () => {
        const css = fs.readFileSync(path.resolve(__dirname, "..", "web", "src", "style.css"), "utf8");
        expect(css).toContain(`--pick-menu-margin: ${MENU_MARGIN}px;`);
        expect(css).toContain("max-width: min(26rem, calc(100vw - 2 * var(--pick-menu-margin)));");
    });
});
