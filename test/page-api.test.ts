// The page's side of a connection that comes and goes (web/src/api.ts): a request nobody answers is a failure its
// caller hears of, the live events are asked for again when the browser has given up on them, and what changed while
// they were down is read again.
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";

/** The browser's EventSource, as far as the page uses it. */
class FakeSource {
    static CLOSED = 2;
    static all: FakeSource[] = [];
    readyState = 0;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onmessage: ((e: {data: string}) => void) | null = null;
    constructor() {
        FakeSource.all.push(this);
    }
}

let asked: string[];
let online: boolean;
beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    asked = [];
    online = true;
    FakeSource.all = [];
    vi.stubGlobal("EventSource", FakeSource);
    vi.stubGlobal("fetch", async (url: string) => {
        asked.push(url);
        if (!online) throw new TypeError("Failed to fetch");
        return new Response(JSON.stringify(url.endsWith("entities") ? {entities: []} : {devices: [], remotes: [], previews: {}}));
    });
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe("a request that gets no answer", () => {
    it("is a failure to whoever asked, so nothing on the page waits for ever", async () => {
        const api = await import("../web/src/api");
        online = false;
        const no = {ok: false, error: expect.stringContaining("didn't answer")};
        expect(await api.saveDevice("d", {} as never, "h")).toMatchObject(no);
        expect(await api.saveRemote("r", {} as never, "h")).toMatchObject(no);
        expect(await api.setSetting("d", "number.x", 5)).toMatchObject(no);
        expect(await api.saveAppearance("d", {})).toMatchObject(no);
    });
});

describe("the live events", () => {
    it("are asked for again when the browser gave up on them, as it does when a restart answers with an error", async () => {
        const api = await import("../web/src/api");
        api.connectEvents();
        FakeSource.all[0].onopen?.();
        FakeSource.all[0].readyState = FakeSource.CLOSED;
        FakeSource.all[0].onerror?.();
        expect(api.liveConnected.value).toBe(false);
        await vi.advanceTimersByTimeAsync(5000);
        expect(FakeSource.all).toHaveLength(2);
        FakeSource.all[1].onopen?.();
        expect(api.liveConnected.value).toBe(true);
    });

    it("are left to the browser while it is reconnecting by itself", async () => {
        const api = await import("../web/src/api");
        api.connectEvents();
        FakeSource.all[0].onerror?.();
        await vi.advanceTimersByTimeAsync(5000);
        expect(FakeSource.all).toHaveLength(1);
    });

    it("back after a break, have what changed meanwhile read again; not the first time", async () => {
        const api = await import("../web/src/api");
        await api.loadEntities();
        asked = [];
        api.connectEvents();
        FakeSource.all[0].onopen?.();
        await vi.advanceTimersByTimeAsync(3000);
        expect([api.inventoryVersion.value, asked]).toEqual([0, []]);
        FakeSource.all[0].onerror?.();
        FakeSource.all[0].onopen?.();
        await vi.advanceTimersByTimeAsync(3000);
        expect(api.inventoryVersion.value).toBe(1);
        expect(asked).toEqual(expect.arrayContaining(["api/entities", "api/getting-started"]));
        expect(asked.some((u) => u.startsWith("api/devices"))).toBe(true);
    });
});
