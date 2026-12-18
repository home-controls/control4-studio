// How the server answers, and what it writes in the add-on's log when a request fails (src/server/answers.ts), over a
// real connection on this machine: 413 for a body over the limit, 400 for one that isn't JSON, 502 and a log line for
// what a route throws, and nothing of a request's body, query or headers in the log.
import http from "node:http";
import type {AddressInfo} from "node:net";

import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi} from "vitest";

import {decoded, MAX_BODY, RequestError, readBody, refuse, send, sendThrown} from "../src/server/answers";
import {serverLog} from "../src/server/server-log";

/** A small API, answered the way main.ts answers its own. */
async function api(route: string, req: http.IncomingMessage, res: http.ServerResponse) {
    if (route === "echo") return send(req, res, 200, {got: await readBody(req)});
    if (route === "ok") return send(req, res, 200, {ok: true});
    if (route.startsWith("named/")) return send(req, res, 200, {name: decoded(route.slice(6))});
    if (route === "stale") return send(req, res, 409, {error: "It changed in Home Assistant since you opened it."});
    if (route === "ha-down") {
        await readBody(req);
        throw new Error("not connected to Home Assistant");
    }
    if (route === "bug") return send(req, res, 200, {n: (undefined as unknown as {length: number}).length});
    if (route === "begun") {
        res.writeHead(200, {"Content-Type": "text/event-stream"});
        res.write(": live\n\n");
        throw new Error("the connection to Home Assistant dropped");
    }
    return refuse(req, res, 404, "Not found");
}

let server: http.Server;
let base: string;
let logged: MockInstance<typeof console.log>;
let errors: MockInstance<typeof console.error>;

beforeAll(async () => {
    server = http.createServer((req, res) => {
        const route = (req.url ?? "/").split("?")[0].replace(/^\/api\//, "");
        api(route, req, res).catch((e: unknown) => sendThrown(req, res, e));
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/`;
});
afterAll(() => {
    server.closeAllConnections();
    server.close();
});
beforeEach(() => {
    logged = vi.spyOn(console, "log").mockImplementation(() => {});
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const post = (route: string, body: string, headers: Record<string, string> = {}) => fetch(base + route, {method: "POST", body, headers});
/** Every line a mock was given, as text. */
const lines = (mock: MockInstance<typeof console.log>) => mock.mock.calls.map((c) => c.join(" "));

describe("a request", () => {
    it("is read as JSON, up to the limit", async () => {
        const res = await post("echo", JSON.stringify({layout: [1, 2]}));
        expect([res.status, await res.json()]).toEqual([200, {got: {layout: [1, 2]}}]);
        const most = JSON.stringify("x".repeat(MAX_BODY - 2));
        expect(most.length).toBe(MAX_BODY);
        expect((await post("echo", most)).status).toBe(200);
        expect(lines(logged).concat(lines(errors))).toEqual([]);
    });

    it("over the limit answers 413, and the answer arrives", async () => {
        for (const size of [MAX_BODY + 1, 3 * MAX_BODY]) {
            const res = await post("echo", "x".repeat(size));
            expect([res.status, await res.json()], String(size)).toEqual([413, {error: "request too large"}]);
        }
        expect(lines(logged)).toEqual(Array(2).fill("Control4 Studio: POST /api/echo answered 413: request too large"));
        expect(lines(errors)).toEqual([]);
        // and the server goes on answering
        expect((await post("echo", "{}")).status).toBe(200);
    });

    it("that isn't JSON answers 400", async () => {
        for (const body of ["not json", "", "{"]) {
            const res = await post("echo", body);
            expect([res.status, await res.json()], body).toEqual([400, {error: "request is not JSON"}]);
        }
        expect(lines(logged)).toEqual(Array(3).fill("Control4 Studio: POST /api/echo answered 400: request is not JSON"));
    });

    it("has an address that can be read, or answers 400", async () => {
        const res = await fetch(`${base}named/a%20b`);
        expect([res.status, await res.json()]).toEqual([200, {name: "a b"}]);
        const bad = await fetch(`${base}named/%E0%A4%A`);
        expect([bad.status, await bad.json()]).toEqual([400, {error: "request address can't be read"}]);
        expect(lines(logged)).toEqual(["Control4 Studio: GET /api/named/%E0%A4%A answered 400: request address can't be read"]);
        expect(lines(errors)).toEqual([]);
    });

    it("rejects with an error that carries its status", async () => {
        const e = new RequestError(413, "request too large");
        expect(e).toBeInstanceOf(Error);
        expect([e.status, e.message, e.name]).toEqual([413, "request too large", "RequestError"]);
    });
});

describe("a request that fails", () => {
    it("answers 502 with what a route threw, and writes it in the log", async () => {
        const res = await post("ha-down", "{}");
        expect([res.status, await res.json()]).toEqual([502, {error: "not connected to Home Assistant"}]);
        // one of Studio's own messages: one line, no stack
        expect(lines(errors)).toEqual(["Control4 Studio: POST /api/ha-down failed 502: not connected to Home Assistant"]);
        expect(lines(logged)).toEqual([]);
    });

    it("logs the stack too when the error is not one of Studio's own messages", async () => {
        const res = await fetch(`${base}bug`);
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({error: expect.stringMatching(/length/)});
        const [line, stack, ...more] = lines(errors);
        expect(line).toMatch(/^Control4 Studio: GET \/api\/bug failed 502: .*length/);
        expect(stack).toMatch(/^TypeError: .*\n\s+at /);
        expect(more).toEqual([]);
    });

    it("logs one short line for an answer a route gives on purpose, and nothing for one that worked", async () => {
        expect((await fetch(`${base}ok`)).status).toBe(200);
        expect(lines(logged)).toEqual([]);
        const res = await post("stale", "{}");
        expect([res.status, await res.json()]).toEqual([409, {error: "It changed in Home Assistant since you opened it."}]);
        const missing = await fetch(`${base}nothing`);
        expect([missing.status, await missing.text()]).toEqual([404, "Not found"]);
        expect(lines(logged)).toEqual([
            "Control4 Studio: POST /api/stale answered 409: It changed in Home Assistant since you opened it.",
            "Control4 Studio: GET /api/nothing answered 404: Not found",
        ]);
        expect(lines(errors)).toEqual([]);
    });

    it("never logs the request's body, its query or its headers", async () => {
        const res = await post("ha-down?token=in-the-query", JSON.stringify({password: "in-the-body"}), {Authorization: "Bearer in-a-header"});
        expect(res.status).toBe(502);
        const all = lines(errors).concat(lines(logged)).join("\n");
        expect(all).toBe("Control4 Studio: POST /api/ha-down failed 502: not connected to Home Assistant");
        for (const secret of ["in-the-query", "in-the-body", "in-a-header"]) expect(all).not.toContain(secret);
    });

    it("ends an answer that had already begun, and still logs it", async () => {
        const res = await fetch(`${base}begun`);
        expect([res.status, await res.text()]).toEqual([200, ": live\n\n"]);
        expect(lines(errors)).toEqual(["Control4 Studio: GET /api/begun failed 502: the connection to Home Assistant dropped"]);
    });
});

describe("what Report a problem keeps", () => {
    it("is each failure's line, a warning under 500 and an error with the start of its stack from 500", async () => {
        const before = serverLog.lines().length;
        await post("stale", "{}");
        await post("bug", "{}");
        const kept = serverLog.lines().slice(before);
        expect(kept.map((l) => [l.level, l.text.split("\n")[0]])).toEqual([
            ["warn", "Control4 Studio: POST /api/stale answered 409: It changed in Home Assistant since you opened it."],
            ["error", "Control4 Studio: POST /api/bug failed 502: Cannot read properties of undefined (reading 'length')"],
        ]);
        expect(kept[1].text.split("\n")[1]).toBe("TypeError: Cannot read properties of undefined (reading 'length')");
        expect(kept[1].text.split("\n").length).toBeLessThanOrEqual(12);
        expect(Date.parse(kept[0].at)).not.toBeNaN();
    });
});
