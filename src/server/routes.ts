/**
 * The add-on's routes that change something, all POST, and the guard each one passes before anything else is read: POST
 * only, and the `X-C4S` header Studio's own page sends, so a page elsewhere can't make a browser send one. main.ts answers
 * a route only by the name postRoute gives it, which a refused request has none of; kept apart so that is tested without
 * starting the server.
 *
 * A new route that changes something is one entry in POST_ROUTES, and its answer under that name in main.ts (which
 * doesn't compile until it has one). Nothing else gets past a GET: postRoute refuses every other request to the API.
 */

/** The POST routes, by what they change, with what each request to one that isn't from Studio's page is told. */
const POST_ROUTES = {
    /** A blueprint: c4_device's without a name (as the page has always asked for it), else the one named. */
    install: {path: /^(?:blueprint|blueprints\/(c4_device|c4_remote|c4_kp_led_notify))\/install$/, elsewhere: "Install from Control4 Studio's page."},
    /** An earlier copy of a blueprint, put back in place of the one Home Assistant has (the body names it by its time). */
    putBack: {path: /^blueprints\/(c4_device|c4_remote|c4_kp_led_notify)\/put-back$/, elsewhere: "Put a blueprint back from Control4 Studio's page."},
    z2mUpdate: {path: /^z2m\/update$/, elsewhere: "Update from Control4 Studio's page."},
    keycaps: {path: /^devices\/([0-9a-f]{32})\/keycaps$/, elsewhere: "Set keycaps from Control4 Studio's page."},
    appearance: {path: /^devices\/([0-9a-f]{32})\/appearance$/, elsewhere: "Change a device's look from Control4 Studio's page."},
    save: {path: /^devices\/([0-9a-f]{32})\/save$/, elsewhere: "Save from Control4 Studio's page."},
    /** A new LED alert or an edit (`alerts/save`), or one taken off or deleted (`alerts/<alert id>/remove`). */
    alert: {path: /^devices\/([0-9a-f]{32})\/alerts\/(?:save|([^/]+)\/remove)$/, elsewhere: "Change LED alerts from Control4 Studio's page."},
    setting: {path: /^devices\/([0-9a-f]{32})\/setting$/, elsewhere: "Change a device's settings from Control4 Studio's page."},
    remoteSave: {path: /^remotes\/([0-9a-f]{32})\/save$/, elsewhere: "Save from Control4 Studio's page."},
    /** What Studio keeps, read from a file: what it would change, and with `apply` in the body the change (export-import.ts). */
    studioImport: {path: /^import$/, elsewhere: "Import from Control4 Studio's page."},
    /**
     * Test this device: one read-only question to a device Studio can't set up (device-test.ts refuses any other), and
     * listening to its buttons. Neither changes the device, but both send to it or hear it through Home Assistant's MQTT.
     */
    testAsk: {path: /^devices\/([0-9a-f]{32})\/test\/ask$/, elsewhere: "Test a device from Control4 Studio's page."},
    testListen: {path: /^devices\/([0-9a-f]{32})\/test\/listen$/, elsewhere: "Test a device from Control4 Studio's page."},
} as const;

export type PostRoute = keyof typeof POST_ROUTES;

export const POST_ROUTE_NAMES = Object.keys(POST_ROUTES) as PostRoute[];

/** A request for a POST route, past its guard: the route's name and what its path names (a device's or remote's id, then an alert's; or a blueprint). */
export type Routed = {[N in PostRoute]: {name: N; of: (string | undefined)[]}}[PostRoute];

/** A request refused before anything is read: 405 for the wrong method, 403 for a POST that isn't from Studio's page. */
export interface Refused {
    name?: undefined;
    status: 403 | 405;
    error: string;
}

/**
 * What main.ts does with a request to the API: answers a POST route by its name, refuses it, or (undefined) reads, which
 * only a GET does. So a route that changes something is in POST_ROUTES, or it is never reached.
 */
export function postRoute(path: string, method: string, headers: Readonly<Record<string, string | string[] | undefined>>): Routed | Refused | undefined {
    for (const name of POST_ROUTE_NAMES) {
        const m = POST_ROUTES[name].path.exec(path);
        if (!m) continue;
        if (method !== "POST") return {status: 405, error: "POST only."};
        if (headers["x-c4s"] !== "1") return {status: 403, error: POST_ROUTES[name].elsewhere};
        return {name, of: m.slice(1)} as Routed;
    }
    return method === "GET" ? undefined : {status: 405, error: "GET only."};
}
