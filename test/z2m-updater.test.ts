// The Zigbee2MQTT page's server side (src/server/z2m-updater.ts) against the demo broker: what it shows, a whole
// update run, and the release files' checks (src/server/z2m-releases.ts).
import {createHash} from "node:crypto";

import {describe, expect, it} from "vitest";

import {demoBroker, memoryReleases} from "../src/server/z2m-demo";
import {buildId} from "../src/server/z2m-deploy";
import {compareVersions, githubReleases, parseSums} from "../src/server/z2m-releases";
import {type JobView, updater} from "../src/server/z2m-updater";

const FAST = {save: 200, proof: 200, rollback: 200, republish: 200, remove: 200};
const SETTLE = {quietMs: 30, maxMs: 500};
const code = (kind: string, v: string) => `// ${kind} ${v}\n`;

function house() {
    const releases = memoryReleases([
        {tag: "v0.4.2-rc.1", candidate: true, extension: code("extension", "0.4.2-rc.1"), converter: code("converter", "0.4.2-rc.1")},
        {tag: "v0.4.1", extension: code("extension", "0.4.1"), converter: code("converter", "0.4.1")},
        {tag: "v0.4.0", extension: code("extension", "0.4.0"), converter: code("converter", "0.4.0")},
    ]);
    const mqtt = demoBroker(
        [
            {base: "zigbee2mqtt", externalJs: true, files: {extension: code("extension", "0.4.0"), converter: code("converter", "0.4.0")}},
            {base: "zigbee2mqtt_2", externalJs: true, files: {}},
            {base: "zigbee2mqtt_3", externalJs: false, files: {}},
        ],
        releases.versions,
    );
    return {mqtt, releases, u: updater(mqtt, releases, FAST, SETTLE)};
}

async function finished(u: ReturnType<typeof updater>): Promise<JobView> {
    for (let i = 0; i < 200; i++) {
        const job = (await u.overview()).job;
        if (job?.finishedAt) return job;
        await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("the run didn't finish");
}

describe("the Zigbee2MQTT page", () => {
    it("shows every instance, the release it runs, and how many are behind the newest full release", async () => {
        const {u} = house();
        await u.overview();
        await new Promise((r) => setTimeout(r, 20));
        const o = await u.overview();
        expect(o.instances.map((i) => [i.base, i.version ?? null, i.externalJs])).toEqual([
            ["zigbee2mqtt", "0.4.0", true],
            ["zigbee2mqtt_2", null, true],
            ["zigbee2mqtt_3", null, false],
        ]);
        expect(o.latest?.tag).toBe("v0.4.1");
        expect(o.releases.map((r) => [r.tag, r.candidate])).toEqual([
            ["v0.4.2-rc.1", true],
            ["v0.4.1", false],
            ["v0.4.0", false],
        ]);
        expect(o.behind).toBe(1);
    });

    it("updates one instance and installs on another in one run, and reports one it can't touch", async () => {
        const {u, mqtt, releases} = house();
        await u.overview();
        await new Promise((r) => setTimeout(r, 20));
        u.run("v0.4.1", ["zigbee2mqtt", "zigbee2mqtt_2", "zigbee2mqtt_3"]);
        const job = await finished(u);
        expect(job.error).toBeUndefined();
        expect(job.steps.map((s) => [s.base, s.install, s.state, s.result])).toEqual([
            ["zigbee2mqtt", false, "done", "updated"],
            ["zigbee2mqtt_2", true, "done", "installed"],
            ["zigbee2mqtt_3", true, "skipped", expect.stringMatching(/external JS is off/)],
        ]);
        const r = await releases.download("v0.4.1");
        expect(buildId(String(mqtt.instance("zigbee2mqtt").files.extension), String(mqtt.instance("zigbee2mqtt").files.converter))).toBe(r.build);
        const o = await u.overview();
        expect(o.instances.find((i) => i.base === "zigbee2mqtt_2")?.version).toBe("0.4.1");
        expect(o.behind).toBe(0);
    });

    it("stops at the first instance that can't be proven, and leaves the rest alone", async () => {
        const releases = memoryReleases([{tag: "v0.4.1", extension: code("extension", "0.4.1"), converter: code("converter", "0.4.1")}]);
        const old = {extension: code("extension", "0.4.0"), converter: code("converter", "0.4.0")};
        const mqtt = demoBroker(
            [
                {base: "a", externalJs: true, files: {...old}, quirks: {startFails: (c) => c.includes("0.4.1")}},
                {base: "b", externalJs: true, files: {...old}},
            ],
            releases.versions,
        );
        const u = updater(mqtt, releases, FAST, SETTLE);
        u.run("v0.4.1", ["a", "b"]);
        const job = await finished(u);
        expect(job.steps.map((s) => [s.base, s.state])).toEqual([
            ["a", "failed"],
            ["b", "skipped"],
        ]);
        expect(job.steps[0].result).toMatch(/put back what it ran before$/);
        expect(mqtt.instance("a").files).toEqual(old);
        expect(mqtt.instance("b").files).toEqual(old);
    });

    it("runs one update at a time", () => {
        const {u} = house();
        u.run("v0.4.1", ["zigbee2mqtt"]);
        expect(() => u.run("v0.4.1", ["zigbee2mqtt"])).toThrow(/already running/);
    });

    it("touches nothing when the release can't be downloaded", async () => {
        const {u, mqtt} = house();
        u.run("v9.9.9", ["zigbee2mqtt"]);
        const job = await finished(u);
        expect(job.error).toMatch(/no release v9\.9\.9/);
        expect(job.steps[0]).toMatchObject({state: "skipped", result: "not tried"});
        expect(mqtt.instance("zigbee2mqtt").files.extension).toBe(code("extension", "0.4.0"));
    });
});

describe("control4-z2m's releases on GitHub", () => {
    const sha = (s: string) => createHash("sha256").update(s).digest("hex");
    const EXT = "// extension 0.4.1\n";
    const CONV = "// converter 0.4.1\n";
    function fakeGitHub(sums: string) {
        const asset = (name: string) => ({name, browser_download_url: `https://example.invalid/v0.4.1/${name}`});
        const files: Record<string, string> = {"control4-extension.mjs": EXT, "control4-converter.mjs": CONV, SHA256SUMS: sums};
        const list = [
            {tag_name: "v0.4.1", draft: false, prerelease: false, published_at: "2026-11-27T00:00:00Z", html_url: "u", assets: Object.keys(files).map(asset)},
            {
                tag_name: "v0.4.2-rc.1",
                draft: false,
                prerelease: true,
                published_at: "2026-11-28T00:00:00Z",
                html_url: "u",
                assets: Object.keys(files).map(asset),
            },
            // a release without the two files (from before they were attached) is never offered
            {tag_name: "v0.3.0", draft: false, prerelease: false, published_at: "2026-10-01T00:00:00Z", html_url: "u", assets: [asset("control4-z2m.zip")]},
            {tag_name: "v0.5.0", draft: true, prerelease: false, published_at: "2026-11-29T00:00:00Z", html_url: "u", assets: Object.keys(files).map(asset)},
        ];
        return (async (url: string) => {
            const u = String(url);
            if (u.includes("/releases?")) return new Response(JSON.stringify(list));
            const name = u.split("/").pop() as string;
            return files[name] === undefined ? new Response("", {status: 404}) : new Response(files[name]);
        }) as typeof fetch;
    }

    it("offers releases and candidates that carry both files, newest first, never drafts", async () => {
        const gh = githubReleases(fakeGitHub(""));
        expect((await gh.list()).map((r) => [r.tag, r.candidate])).toEqual([
            ["v0.4.2-rc.1", true],
            ["v0.4.1", false],
        ]);
    });

    it("downloads a release's two files when they match its SHA256SUMS, with the build they make", async () => {
        const gh = githubReleases(fakeGitHub(`${sha("zip")}  control4-z2m.zip\n${sha(EXT)}  control4-extension.mjs\n${sha(CONV)}  control4-converter.mjs\n`));
        expect(await gh.download("v0.4.1")).toEqual({extension: EXT, converter: CONV, build: buildId(EXT, CONV)});
    });

    it("refuses files that don't match their SHA256SUMS", async () => {
        const gh = githubReleases(fakeGitHub(`${sha("tampered")}  control4-extension.mjs\n${sha(CONV)}  control4-converter.mjs\n`));
        await expect(gh.download("v0.4.1")).rejects.toThrow(/control4-extension\.mjs of v0\.4\.1 doesn't match its SHA256SUMS/);
    });

    it("reads SHA256SUMS lines in either form", () => {
        expect(parseSums(`${"a".repeat(64)}  one.mjs\n${"B".repeat(64)} *dir/two.mjs\nnot a line\n`)).toEqual(
            new Map([
                ["one.mjs", "a".repeat(64)],
                ["two.mjs", "b".repeat(64)],
            ]),
        );
    });

    it("orders versions with a candidate before its release", () => {
        const v = ["0.4.1", "0.4.2", "0.4.2-rc.1", "0.4.2-rc.2", "0.10.0", "dev"].sort(compareVersions);
        expect(v).toEqual(["dev", "0.4.1", "0.4.2-rc.1", "0.4.2-rc.2", "0.4.2", "0.10.0"]);
    });
});
