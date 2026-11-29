/**
 * The add-on's routes that change something (POST), and the guard each one passes first: POST only, and the `X-C4S`
 * header Studio's own page sends, so a page elsewhere can't make a browser send one. main.ts answers them; kept apart so
 * the routes and the guard are tested without starting the server.
 */

/** The POST routes on a device or a remote, by what they change: each matches `devices/<id>/...` or `remotes/<id>/...`. */
export const POST_ROUTES = {
    keycaps: /^devices\/([0-9a-f]{32})\/keycaps$/,
    appearance: /^devices\/([0-9a-f]{32})\/appearance$/,
    save: /^devices\/([0-9a-f]{32})\/save$/,
    /** A new LED alert or an edit (`alerts/save`), or one taken off or deleted (`alerts/<alert id>/remove`). */
    alert: /^devices\/([0-9a-f]{32})\/alerts\/(?:save|([^/]+)\/remove)$/,
    setting: /^devices\/([0-9a-f]{32})\/setting$/,
    remoteSave: /^remotes\/([0-9a-f]{32})\/save$/,
} as const;

/** What each POST route says when its request didn't come from Studio's page. */
export const NOT_FROM_STUDIO: Record<keyof typeof POST_ROUTES, string> = {
    keycaps: "Set keycaps from Control4 Studio's page.",
    appearance: "Change a device's look from Control4 Studio's page.",
    save: "Save from Control4 Studio's page.",
    alert: "Change LED alerts from Control4 Studio's page.",
    setting: "Change a device's settings from Control4 Studio's page.",
    remoteSave: "Save from Control4 Studio's page.",
};

/** Why a request to a POST route is refused before it is read (405 not a POST, 403 not from Studio's page), or undefined. */
export function refused(
    route: keyof typeof POST_ROUTES,
    method: string,
    headers: Readonly<Record<string, string | string[] | undefined>>,
): {status: 403 | 405; error: string} | undefined {
    if (method !== "POST") return {status: 405, error: "POST only."};
    if (headers["x-c4s"] !== "1") return {status: 403, error: NOT_FROM_STUDIO[route]};
    return undefined;
}
