/**
 * control4-z2m's releases on GitHub: the ones Studio can put on a Zigbee2MQTT instance (releases and release
 * candidates that carry both files and their SHA256SUMS), and a release's two files, checked against its SHA256SUMS
 * before anything uses them.
 */

import {createHash} from "node:crypto";

import {compareVersions, type ReleaseInfo} from "../model/z2m-status";
import {buildId, type Release} from "./z2m-deploy";

export {compareVersions, type ReleaseInfo};

export const REPO = "home-controls/control4-z2m";
/** The release assets, as control4-z2m's release workflow names them. */
const ASSETS = {extension: "control4-extension.mjs", converter: "control4-converter.mjs", sums: "SHA256SUMS"} as const;
/** How long the release list is kept before GitHub is asked again. */
const LIST_TTL = 10 * 60_000;
/** How long GitHub may take: to list the releases (pages wait for it), and to give one file. */
const LIST_TIMEOUT = 10_000;
const FILE_TIMEOUT = 60_000;

interface GitHubRelease {
    tag_name: string;
    draft: boolean;
    prerelease: boolean;
    published_at: string;
    html_url: string;
    assets: {name: string; browser_download_url: string}[];
}

const headers = {Accept: "application/vnd.github+json", "User-Agent": "control4-studio"};

/** Release candidates are tagged vX.Y.Z-rc.N (or -rcN); anything else marked a pre-release is one too. */
const isCandidate = (r: GitHubRelease) => r.prerelease || /-rc\.?\d+$/.test(r.tag_name);

export interface Releases {
    /** The releases Studio can install, newest first. */
    list(): Promise<ReleaseInfo[]>;
    /** A release's two files, checked against its SHA256SUMS, and the build they make. */
    download(tag: string): Promise<Release>;
}

/** control4-z2m's releases, read from GitHub through `get` (fetch, or a fake in the tests). */
export function githubReleases(get: typeof fetch = fetch): Releases {
    let cache: {at: number; releases: GitHubRelease[]} | undefined;
    const usable = (r: GitHubRelease) => !r.draft && Object.values(ASSETS).every((name) => r.assets.some((a) => a.name === name));
    async function all(): Promise<GitHubRelease[]> {
        if (cache && Date.now() - cache.at < LIST_TTL) return cache.releases;
        const res = await get(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {headers, signal: AbortSignal.timeout(LIST_TIMEOUT)});
        if (!res.ok) throw new Error(`GitHub didn't list control4-z2m's releases (HTTP ${res.status})`);
        const releases = ((await res.json()) as GitHubRelease[]).filter(usable);
        cache = {at: Date.now(), releases};
        return releases;
    }
    async function bytes(url: string): Promise<Buffer> {
        const res = await get(url, {headers: {"User-Agent": "control4-studio"}, signal: AbortSignal.timeout(FILE_TIMEOUT)});
        if (!res.ok) throw new Error(`downloading ${url.split("/").pop()}: HTTP ${res.status}`);
        return Buffer.from(await res.arrayBuffer());
    }
    return {
        async list() {
            return (await all())
                .map((r) => ({
                    tag: r.tag_name,
                    version: r.tag_name.replace(/^v/, ""),
                    candidate: isCandidate(r),
                    publishedAt: r.published_at,
                    url: r.html_url,
                }))
                .sort((a, b) => compareVersions(b.version, a.version));
        },
        async download(tag) {
            const r = (await all()).find((x) => x.tag_name === tag);
            if (!r) throw new Error(`control4-z2m has no release ${tag} with both files`);
            const url = (name: string) => r.assets.find((a) => a.name === name)?.browser_download_url as string;
            const [extension, converter, sums] = await Promise.all([bytes(url(ASSETS.extension)), bytes(url(ASSETS.converter)), bytes(url(ASSETS.sums))]);
            const want = parseSums(sums.toString("utf8"));
            for (const [name, data] of [
                [ASSETS.extension, extension],
                [ASSETS.converter, converter],
            ] as const) {
                const got = createHash("sha256").update(data).digest("hex");
                if (want.get(name) !== got) throw new Error(`${name} of ${tag} doesn't match its SHA256SUMS: not used`);
            }
            return {extension: extension.toString("utf8"), converter: converter.toString("utf8"), build: buildId(extension, converter)};
        },
    };
}

/** A SHA256SUMS file (`<hash>  <name>` or `<hash> *<name>` per line): name -> hash. */
export function parseSums(text: string): Map<string, string> {
    const out = new Map<string, string>();
    for (const line of text.split(/\r?\n/)) {
        const m = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line.trim());
        if (m) out.set(m[2].replace(/^.*\//, ""), m[1].toLowerCase());
    }
    return out;
}
