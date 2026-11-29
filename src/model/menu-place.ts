/**
 * Where an entity picker's menu opens. The menu is as wide as its names: at least its field, at most the page less
 * MENU_MARGIN on each side (style.css, `.pick-menu`). It opens from the field's left edge, or from the field's right edge
 * when it would otherwise run past the page's right edge less MENU_MARGIN. Pure, so it is tested without a browser.
 */

/** The gap a menu keeps from the page's edges: `--pick-menu-margin` in style.css. */
export const MENU_MARGIN = 16;

/**
 * The page's right edge for a menu: inside the scrolling page's vertical scrollbar (its left edge plus its client width,
 * which leaves the scrollbar out), not its outer box.
 */
export function pageRight(page: {left: number; clientWidth: number}): number {
    return page.left + page.clientWidth;
}

/** Whether a menu `menuWidth` wide, opened from a field whose left edge is at `fieldLeft`, opens from the field's right edge instead. */
export function menuFlips(fieldLeft: number, menuWidth: number, right: number): boolean {
    return fieldLeft + menuWidth > right - MENU_MARGIN;
}
