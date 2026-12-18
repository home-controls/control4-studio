// The add-on's routes that change something (src/server/routes.ts): what each matches, and the guard every one passes
// before main.ts, which answers a route only by the name it is given here, reads anything: POST only, and Studio's own
// X-C4S header. And that nothing else changes anything: any other request that isn't a GET is refused here, and main.ts
// has no guard of its own.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

import {describe, expect, it} from "vitest";

import {POST_ROUTE_NAMES, postRoute} from "../src/server/routes";

/** main.ts as code: its comments say POST and X-C4S, and may. */
const MAIN = fs
    .readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "server", "main.ts"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const ID = "a".repeat(32);
const FROM_STUDIO = {"x-c4s": "1"};
/** A request path for each route. */
const PATHS = {
    install: "blueprints/c4_remote/install",
    putBack: "blueprints/c4_kp_led_notify/put-back",
    z2mUpdate: "z2m/update",
    keycaps: `devices/${ID}/keycaps`,
    appearance: `devices/${ID}/appearance`,
    save: `devices/${ID}/save`,
    alert: `devices/${ID}/alerts/c4_led_alert_door/remove`,
    setting: `devices/${ID}/setting`,
    remoteSave: `remotes/${ID}/save`,
    studioImport: "import",
    testAsk: `devices/${ID}/test/ask`,
    testListen: `devices/${ID}/test/listen`,
};

describe("the routes that change something", () => {
    it("are each found by their path, with what it names", () => {
        expect(Object.keys(PATHS)).toEqual(POST_ROUTE_NAMES);
        const of = (path: string) => postRoute(path, "POST", FROM_STUDIO);
        for (const name of ["keycaps", "appearance", "save", "setting", "remoteSave", "testAsk", "testListen"] as const)
            expect(of(PATHS[name])).toEqual({name, of: [ID]});
        expect(of(PATHS.install)).toEqual({name: "install", of: ["c4_remote"]});
        expect(of("blueprint/install")).toEqual({name: "install", of: [undefined]});
        expect(of(PATHS.putBack)).toEqual({name: "putBack", of: ["c4_kp_led_notify"]});
        expect(of(PATHS.z2mUpdate)).toEqual({name: "z2mUpdate", of: []});
        expect(of(PATHS.studioImport)).toEqual({name: "studioImport", of: []});
        // an LED alert: a new one or an edit, or one taken off or deleted by its id
        expect(of(`devices/${ID}/alerts/save`)).toEqual({name: "alert", of: [ID, undefined]});
        expect(of(PATHS.alert)).toEqual({name: "alert", of: [ID, "c4_led_alert_door"]});
    });

    /** Paths around the routes, and ones nobody answers. */
    const OTHERS = [
        "devices",
        `devices/${ID}`,
        `devices/${ID}/save/x`,
        `devices/${ID.slice(1)}/save`,
        `devices/${ID}/alerts/a/b/remove`,
        `devices/${ID}/backups`,
        // Test this device: who the device is is read; asking it and listening to it are the POSTs above
        `devices/${ID}/test`,
        `devices/${ID}/test/other`,
        `devices/${ID}/test/ask/x`,
        `remotes/${ID}/setting`,
        "blueprint",
        "blueprints/c4_remote",
        "blueprints/other/install",
        "blueprints/c4_device/backups",
        "blueprints/other/put-back",
        "blueprint/put-back",
        "export",
        "import/apply",
        "export/import",
        "z2m",
        "getting-started",
        "meta",
        "something/new",
    ];

    it("are nothing around them: a GET there is read, or no API", () => {
        for (const path of OTHERS) expect(postRoute(path, "GET", {}), path).toBeUndefined();
    });

    it("are the only requests past a GET: a route that changes something is in the table, or it is never reached", () => {
        for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "post", ""])
            for (const path of OTHERS) expect(postRoute(path, method, FROM_STUDIO), `${method} ${path}`).toEqual({status: 405, error: "GET only."});
    });

    it("leave main.ts no guard of its own: it never looks for a POST or the header, only for a route's name", () => {
        expect(MAIN).toContain("postRoute(route, method, req.headers)");
        expect(MAIN).not.toMatch(/x-c4s/i);
        expect(MAIN).not.toMatch(/["'`]POST["'`]/);
        // and each route in the table has its answer there
        for (const name of POST_ROUTE_NAMES) expect(MAIN, name).toContain(`post?.name === "${name}"`);
    });

    it("refuse anything but a POST from Studio's page, giving main.ts no route to answer", () => {
        for (const path of Object.values(PATHS)) {
            expect(postRoute(path, "GET", FROM_STUDIO), path).toEqual({status: 405, error: "POST only."});
            expect(postRoute(path, "DELETE", FROM_STUDIO), path).toEqual({status: 405, error: "POST only."});
            for (const headers of [{}, {"x-c4s": "0"}, {"x-c4s": ["1", "1"]}]) {
                const r = postRoute(path, "POST", headers);
                expect(r, path).toMatchObject({status: 403});
                expect(r?.name, path).toBeUndefined();
            }
        }
        // each says where from: an LED alert's removal is one of them
        expect(postRoute(PATHS.alert, "POST", {})).toEqual({status: 403, error: "Change LED alerts from Control4 Studio's page."});
        // a question to a device under test from a page elsewhere is refused before its question is read
        expect(postRoute(PATHS.testAsk, "POST", {})).toEqual({status: 403, error: "Test a device from Control4 Studio's page."});
    });
});
