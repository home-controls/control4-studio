// The add-on's routes that change something (src/server/routes.ts): what each matches, and the guard every one passes
// before main.ts reads its body: POST only, and Studio's own X-C4S header.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {POST_ROUTES, refused} from "../src/server/routes";

const DEVICE = "a".repeat(32);

describe("the routes that change something", () => {
    it("match a device's or remote's own route, and nothing around it", () => {
        expect(POST_ROUTES.save.exec(`devices/${DEVICE}/save`)?.[1]).toBe(DEVICE);
        expect(POST_ROUTES.setting.exec(`devices/${DEVICE}/setting`)?.[1]).toBe(DEVICE);
        expect(POST_ROUTES.remoteSave.exec(`remotes/${DEVICE}/save`)?.[1]).toBe(DEVICE);
        // an LED alert: a new one or an edit, or one taken off or deleted by its id
        expect(POST_ROUTES.alert.exec(`devices/${DEVICE}/alerts/save`)?.slice(1)).toEqual([DEVICE, undefined]);
        expect(POST_ROUTES.alert.exec(`devices/${DEVICE}/alerts/c4_led_alert_door/remove`)?.slice(1)).toEqual([DEVICE, "c4_led_alert_door"]);
        for (const route of [`devices/${DEVICE}/save/x`, `devices/${DEVICE.slice(1)}/save`, `devices/${DEVICE}/alerts/a/b/remove`, `remotes/${DEVICE}/setting`])
            expect(Object.values(POST_ROUTES).some((re) => re.test(route))).toBe(false);
    });

    it("refuse anything but a POST from Studio's page, before reading it", () => {
        for (const route of Object.keys(POST_ROUTES) as (keyof typeof POST_ROUTES)[]) {
            expect(refused(route, "GET", {"x-c4s": "1"})).toEqual({status: 405, error: "POST only."});
            expect(refused(route, "POST", {})?.status).toBe(403);
            expect(refused(route, "POST", {"x-c4s": "0"})?.status).toBe(403);
            expect(refused(route, "POST", {"x-c4s": "1"})).toBeUndefined();
        }
        // deleting an LED alert is one of them
        expect(refused("alert", "POST", {})).toEqual({status: 403, error: "Change LED alerts from Control4 Studio's page."});
    });

    it("are each guarded where main.ts answers them", () => {
        const main = fs.readFileSync(path.resolve(__dirname, "..", "src", "server", "main.ts"), "utf8");
        for (const route of Object.keys(POST_ROUTES)) {
            expect(main).toContain(`POST_ROUTES.${route}.exec(route)`);
            expect(main).toContain(`refused("${route}", method, req.headers)`);
        }
    });
});
