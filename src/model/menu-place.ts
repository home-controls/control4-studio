/**
 * Where an entity picker's menu opens. The menu is as wide as its names: at least its field, at most the page less
 * MENU_MARGIN on each side (style.css, `.pick-menu`). It opens from the field's left edge, moved left only as far as it
 * takes to end MENU_MARGIN inside the page's right edge, and never past its left one. Pure, so it is tested without a
 * browser.
 */

/** The gap a menu keeps from the page's edges: `--pick-menu-margin` in style.css. */
export const MENU_MARGIN = 16;

/** How far left of its field's left edge a menu `menuWidth` wide opens, in px: 0, or negative. */
export function menuShift(fieldLeft: number, menuWidth: number, page: {left: number; clientWidth: number}): number {
    // inside the page's scrollbar: its client width leaves the scrollbar out
    const furthest = page.left + page.clientWidth - MENU_MARGIN - menuWidth;
    return Math.min(0, Math.max(page.left + MENU_MARGIN, furthest) - fieldLeft);
}
