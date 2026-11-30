// The add-on's routes that change something (src/server/routes.ts): what each matches, and the guard every one passes
// before main.ts, which answers a route only by the name it is given here, reads anything: POST only, and Studio's own
// X-C4S header.
import {describe, expect, it} from "vitest";

import {POST_ROUTE_NAMES, postRoute} from "../src/server/routes";

const ID = "a".repeat(32);
const FROM_STUDIO = {"x-c4s": "1"};
/** A request path for each route. */
const PATHS = {
    install: "blueprints/c4_remote/install",
    z2mUpdate: "z2m/update",
    keycaps: `devices/${ID}/keycaps`,
    appearance: `devices/${ID}/appearance`,
    save: `devices/${ID}/save`,
    alert: `devices/${ID}/alerts/c4_led_alert_door/remove`,
    setting: `devices/${ID}/setting`,
    remoteSave: `remotes/${ID}/save`,
};

describe("the routes that change something", () => {
    it("are each found by their path, with what it names", () => {
        expect(Object.keys(PATHS)).toEqual(POST_ROUTE_NAMES);
        const of = (path: string) => postRoute(path, "POST", FROM_STUDIO);
        for (const name of ["keycaps", "appearance", "save", "setting", "remoteSave"] as const) expect(of(PATHS[name])).toEqual({name, of: [ID]});
        expect(of(PATHS.install)).toEqual({name: "install", of: ["c4_remote"]});
        expect(of("blueprint/install")).toEqual({name: "install", of: [undefined]});
        expect(of(PATHS.z2mUpdate)).toEqual({name: "z2mUpdate", of: []});
        // an LED alert: a new one or an edit, or one taken off or deleted by its id
        expect(of(`devices/${ID}/alerts/save`)).toEqual({name: "alert", of: [ID, undefined]});
        expect(of(PATHS.alert)).toEqual({name: "alert", of: [ID, "c4_led_alert_door"]});
    });

    it("are nothing around them: those are read, or no API", () => {
        for (const path of [
            "devices",
            `devices/${ID}`,
            `devices/${ID}/save/x`,
            `devices/${ID.slice(1)}/save`,
            `devices/${ID}/alerts/a/b/remove`,
            `remotes/${ID}/setting`,
            "blueprint",
            "blueprints/c4_remote",
            "blueprints/other/install",
            "z2m",
        ])
            expect(postRoute(path, "POST", FROM_STUDIO), path).toBeUndefined();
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
    });
});
