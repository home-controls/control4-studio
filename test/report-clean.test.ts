// What Report a problem takes out of a report before the person sees it (src/model/report-clean.ts): the names Home
// Assistant knows, IEEE addresses but their last four digits, IP and MAC addresses, web and email addresses, host names
// and anything that looks like a secret. And what it leaves: the words a report needs to be read.
import {describe, expect, it} from "vitest";

import {cleanText, type KnownNames, nameTable} from "../src/model/report-clean";

const known: KnownNames = {
    person: [["person.alex", "Alex Example"]],
    area: [
        ["Kitchen", "kitchen"],
        ["Living room", "living_room"],
    ],
    device: [
        [null, "Kitchen Keypad"],
        ["Hall dimmer", "C4-DIM1-Z"],
    ],
    entity: [
        ["light.kitchen_ceiling", "Kitchen ceiling"],
        ["event.kitchen_keypad_control4_events", "Kitchen Keypad Control4 events"],
        ["zone.home", "Home"],
    ],
};
const table = nameTable(known);
const clean = (text: string) => cleanText(text, table);

describe("names", () => {
    it("become their kind and their place in the list, each of a thing's names the same", () => {
        expect(clean("Kitchen Keypad in Kitchen, light.kitchen_ceiling (Kitchen ceiling) by Alex Example")).toBe(
            "device 1 in area 1, entity 1 (entity 1) by person 1",
        );
        expect(clean("Hall dimmer is a C4-DIM1-Z in living_room, also called Living room")).toBe("device 2 is a device 2 in area 2, also called area 2");
        expect(clean("person.alex pressed it")).toBe("person 1 pressed it");
    });

    it("are found whatever their case and spacing", () => {
        expect(clean("KITCHEN KEYPAD and kitchen  keypad and living\nroom")).toBe("device 1 and device 1 and area 2");
    });

    it("are found whole: the longest first, never inside a longer word or id", () => {
        expect(clean("Kitchen Keypad Control4 events")).toBe("entity 2");
        expect(clean("Kitchenette and light.kitchen_ceiling_2 and Kitchen.")).toBe("Kitchenette and light.kitchen_ceiling_2 and area 1.");
        expect(clean("c4_device_kitchen_keypad")).toBe("c4_device_kitchen_keypad");
    });

    it("leave Studio's own words, even when a name is one of them", () => {
        // zone.home is called Home: Home Assistant stays Home Assistant
        expect(clean("Home Assistant refused; Home is entity 3; Control4 Studio and Zigbee2MQTT and control4-z2m")).toBe(
            "Home Assistant refused; entity 3 is entity 3; Control4 Studio and Zigbee2MQTT and control4-z2m",
        );
        const studio = nameTable({device: [["Studio"], ["MQTT"]], area: [["Zigbee"]]});
        expect(studio).toEqual([]);
        expect(cleanText("Studio, MQTT and Zigbee", studio)).toBe("Studio, MQTT and Zigbee");
    });

    it("too short, or only digits and marks, are left", () => {
        expect(nameTable({area: [["TV"], ["12"], ["1-2-3"], ["  "], [null], [undefined]]})).toEqual([]);
        expect(nameTable({area: [["Den"]]})).toEqual([["Den", "area 1"]]);
    });

    it("that two things share keep the first label, and a person's name comes before everything else's", () => {
        const t = nameTable({entity: [["Alex"]], device: [["Alex"]], person: [[], ["Alex"]]});
        expect(t).toEqual([["Alex", "person 2"]]);
        expect(cleanText("Alex", t)).toBe("person 2");
    });

    it("are numbered by their place, so two reports and the page give the same label", () => {
        const again = nameTable(known);
        expect(again).toEqual(table);
        expect(cleanText("Hall dimmer", again)).toBe(cleanText("Hall dimmer", table));
        expect(cleanText("Hall dimmer", nameTable({device: [[], [], ["Hall dimmer"]]}))).toBe("device 3");
    });

    it("may hold what a pattern would read specially", () => {
        const t = nameTable({device: [["Lamp (left) [2]"], ["a.b*c+"]]});
        expect(cleanText("Lamp (left) [2] and a.b*c+ and aXb*c+", t)).toBe("device 1 and device 2 and aXb*c+");
    });

    it("are in a large house's table and found quickly", () => {
        const many: KnownNames = {entity: Array.from({length: 5000}, (_, i) => [`sensor.thing_${i}`, `Thing number ${i}`])};
        const t = nameTable(many);
        const from = Date.now();
        expect(cleanText("Thing number 4321 and sensor.thing_17", t)).toBe("entity 4322 and entity 18");
        expect(Date.now() - from).toBeLessThan(2000);
    });

    it("with no table, only the patterns below are cleaned", () => {
        expect(cleanText("Kitchen Keypad at 192.0.2.20")).toBe("Kitchen Keypad at [ip]");
    });
});

describe("IEEE addresses", () => {
    it("keep their last four hex digits", () => {
        expect(clean("0x000fff0000a1b2c3 left; 0x000FFF0000A1B2C3")).toBe("0x…b2c3 left; 0x…B2C3");
        expect(clean("ZHA's 00:0f:ff:00:00:a1:b2:c3")).toBe("ZHA's …:b2:c3");
    });

    it("are whole: a shorter or longer hex number is something else", () => {
        expect(clean("0x0006 and 0xc25c")).toBe("0x0006 and 0xc25c");
    });
});

describe("addresses", () => {
    it("IPv4, with a port", () => {
        expect(clean("from 192.0.2.20, to 10.0.0.1:8123.")).toBe("from [ip], to [ip].");
    });

    it("IPv6, in full and shortened, with a zone or an IPv4 end", () => {
        expect(clean("2001:0db8:85a3:0000:0000:8a2e:0370:7334 and 2001:db8::8a2e:370:7334")).toBe("[ip] and [ip]");
        expect(clean("fe80::1%eth0, ::1 and ::ffff:192.0.2.20")).toBe("[ip], [ip] and [ip]");
    });

    it("MAC addresses", () => {
        expect(clean("ac:de:48:00:11:22 and AC-DE-48-00-11-22")).toBe("[mac] and [mac]");
    });

    it("web addresses, with whatever they carry", () => {
        expect(clean("GET https://example.org/api/hassio_ingress/abcDEF123/x?y=1 failed")).toBe("GET [url] failed");
        expect(clean("ws://192.0.2.20:8123/api/websocket and mqtt://broker:1883")).toBe("[url] and [url]");
    });

    it("but not a file's, whose path says where the code is", () => {
        expect(clean("at file:///app/server.mjs:120:7")).toBe("at file:///app/server.mjs:120:7");
    });

    it("email addresses", () => {
        expect(clean("ask someone@example.org")).toBe("ask [email]");
    });

    it("host names, by their top-level domain or a port", () => {
        expect(clean("homeassistant.local and my-house.duckdns.org and nas.lan:445")).toBe("[host] and [host] and [host]");
        expect(clean("core-mosquitto:1883 and localhost:8099")).toBe("[host] and [host]");
    });

    it("and leave what only looks like one", () => {
        const text = "server.mjs, c4_device.yaml, light.kitchen_main, sensor.power, 2026-12-18T10:20:30.000Z, 12:34:56, v0.8.4, 2026.12.1, answered 400: no";
        expect(cleanText(text)).toBe(text);
    });
});

describe("secrets", () => {
    it("an Authorization header's token", () => {
        expect(clean("Authorization: Bearer abc.def-ghi")).toBe("Authorization: Bearer [token]");
    });

    it("a JWT, as Home Assistant's long-lived tokens are", () => {
        expect(clean("token eyJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJ4In0.c2lnbmF0dXJl here")).toBe("token [token] here");
    });

    it("a key's value", () => {
        expect(clean('password=hunter22 access_token: "abc" {"api_key":"xyz"} secret = s3cr3t')).toBe(
            'password=[token] access_token: "[token]" {"api_key":"[token]"} secret = [token]',
        );
        expect(clean("Home Assistant refused the token")).toBe("Home Assistant refused the token");
    });

    it("long hex: Home Assistant's ids, and longer", () => {
        expect(clean("POST /api/devices/0123456789abcdef0123456789abcdef/save")).toBe("POST /api/devices/[id]/save");
        expect(clean(`supervisor ${"ab12".repeat(16)}`)).toBe("supervisor [token]");
    });

    it("long runs of mixed-case letters and digits, but not a long lowercase name", () => {
        expect(clean("key Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MEFCQ0RFRg== end")).toBe("key [token] end");
        const path = "/homeassistant/blueprints/automation/control4-studio/c4_kp_led_notify_backup";
        expect(clean(path)).toBe(path);
    });
});

describe("a home folder", () => {
    it("loses its owner's name", () => {
        expect(clean("at /home/alex/dev/x.js and /Users/alex/x")).toBe("at /home/[user]/dev/x.js and /Users/[user]/x");
    });

    it("on Windows too, either way its path is written", () => {
        // the path is put together here, so this file holds no Windows home folder for the privacy check to find
        const windows = (sep: string, user: string) => ["D:", "Users", user, "x"].join(sep);
        for (const sep of ["\\", "/"]) expect(clean(`at ${windows(sep, "alex")}`)).toBe(`at ${windows(sep, "[user]")}`);
    });
});

describe("a whole log line", () => {
    it("keeps what a report needs and loses the rest", () => {
        expect(
            clean(
                "Control4 Studio: POST /api/devices/0123456789abcdef0123456789abcdef/save failed 502: Kitchen Keypad (0x000fff0000a1b2c3) didn't answer at 192.0.2.20",
            ),
        ).toBe("Control4 Studio: POST /api/devices/[id]/save failed 502: device 1 (0x…b2c3) didn't answer at [ip]");
    });

    it("cleaned twice is cleaned once", () => {
        const once = clean("Kitchen Keypad at 192.0.2.20, 0x000fff0000a1b2c3, Bearer abc");
        expect(clean(once)).toBe(once);
    });
});
