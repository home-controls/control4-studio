// Where this repository's copy of control4-z2m's contract stands in control4-z2m, so the two repositories' pull
// requests can merge in either order and the pin follows in a pull request of its own (.github/workflows/contract-follow.yml).
//
//   node tools/contract-status.mjs check     CI: the copy is control4-z2m's contract at the pinned commit, and that
//                                            commit is on control4-z2m's main (or in one of its open pull requests,
//                                            with a warning: the follow workflow opens a re-pin once that merges)
//   node tools/contract-status.mjs release   a release: the copy is pinned to a control4-z2m release tag
//   node tools/contract-status.mjs follow    the follow workflow: re-pin to the newest control4-z2m release (else
//                                            main) whose contract is byte-identical to the copy, and say whether a
//                                            release changed the contract. Writes only contract/control4-z2m.source.json,
//                                            and prints key=value lines for the workflow.
//
// GH_TOKEN, when set, is used for GitHub's API (a higher rate limit); control4-z2m is public, so none is needed.
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const REPO = "home-controls/control4-z2m";
const FILE = "contract/home-assistant.json";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "contract", "control4-z2m.source.json");
const RELEASE_TAG = /^v\d+\.\d+\.\d+$/;

const headers = {"User-Agent": "control4-studio", ...(process.env.GH_TOKEN ? {Authorization: `Bearer ${process.env.GH_TOKEN}`} : {})};

async function api(route) {
    const res = await fetch(`https://api.github.com/repos/${REPO}/${route}`, {headers: {...headers, Accept: "application/vnd.github+json"}});
    if (res.status === 404 || res.status === 422) return undefined;
    if (!res.ok) throw new Error(`GitHub ${route}: HTTP ${res.status}`);
    return res.json();
}

/** The sha256 of control4-z2m's contract at `ref`, or undefined when it has none there. */
async function contractAt(ref) {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${ref}/${FILE}`, {headers: {"User-Agent": "control4-studio"}});
    if (res.status === 404) return undefined;
    if (!res.ok) throw new Error(`${FILE} at ${ref}: HTTP ${res.status}`);
    return createHash("sha256")
        .update(Buffer.from(await res.arrayBuffer()))
        .digest("hex");
}

/** Whether `commit` is on control4-z2m's main. */
async function onMain(commit) {
    const cmp = await api(`compare/${commit}...main`);
    return cmp?.status === "ahead" || cmp?.status === "identical";
}

/** control4-z2m's releases (not candidates), newest first: [{tag, commit}]. */
async function releases() {
    const list = (await api("releases?per_page=30")) ?? [];
    const out = [];
    for (const r of list) {
        if (r.draft || r.prerelease || !RELEASE_TAG.test(r.tag_name)) continue;
        const c = await api(`commits/${encodeURIComponent(r.tag_name)}`);
        if (c) out.push({tag: r.tag_name, commit: c.sha});
    }
    return out;
}

const source = () => JSON.parse(fs.readFileSync(SOURCE, "utf8"));
const fail = (msg) => {
    console.log(`::error::${msg}`);
    process.exit(1);
};

async function check() {
    const src = source();
    const upstream = await contractAt(src.commit);
    if (upstream === undefined) fail(`control4-z2m has no ${FILE} at ${src.commit} (the commit contract/control4-z2m.source.json names)`);
    if (upstream !== src.sha256) fail(`contract/control4-z2m.json isn't control4-z2m's contract at ${src.commit}: run npm run sync-contract -- <tag>`);
    if (await onMain(src.commit)) {
        console.log(`contract: control4-z2m ${src.ref} (${src.commit.slice(0, 12)}), on its main`);
        return;
    }
    const pulls = (await api(`commits/${src.commit}/pulls`)) ?? [];
    const merged = pulls.filter((p) => p.merged_at);
    if (merged.length) {
        // Squash-merged: the commit itself never reaches main, but its contract did.
        console.log(
            `::warning::The contract is pinned to a commit of control4-z2m pull request ${merged.map((p) => `#${p.number}`).join(", ")}, which is merged. Once this is on main, the contract-follow workflow opens a pull request that re-pins it to control4-z2m's main or release.`,
        );
        return;
    }
    const open = pulls.filter((p) => p.state === "open");
    if (open.length) {
        console.log(
            `::warning::The contract is pinned to control4-z2m pull request ${open.map((p) => `#${p.number}`).join(", ")}, which isn't merged yet. Merge either pull request first: once control4-z2m's is merged or released, the contract-follow workflow opens a pull request that re-pins the contract here.`,
        );
        return;
    }
    fail(
        `The contract is pinned to ${src.commit}, which is neither on control4-z2m's main nor in one of its pull requests, open or merged: run npm run sync-contract -- <tag>`,
    );
}

async function release() {
    const src = source();
    if (!RELEASE_TAG.test(src.ref))
        fail(
            `The contract is pinned to control4-z2m '${src.ref}', not a release tag. contract-follow opens a pull request that pins it to the release that has it (merge it); or run npm run sync-contract -- <tag>.`,
        );
    const c = await api(`commits/${encodeURIComponent(src.ref)}`);
    if (c?.sha !== src.commit) fail(`control4-z2m ${src.ref} is ${c?.sha ?? "missing"}, not the pinned ${src.commit}: run npm run sync-contract -- ${src.ref}`);
    console.log(`contract: control4-z2m ${src.ref}`);
}

async function follow() {
    const src = source();
    const out = {};
    const rels = await releases();
    /** The newest release whose contract is the copy, else the newest main commit that has it. */
    let target;
    for (const r of rels) {
        if ((await contractAt(r.commit)) === src.sha256) {
            target = {ref: r.tag, commit: r.commit};
            break;
        }
    }
    if (!target && !RELEASE_TAG.test(src.ref)) {
        const history = (await api(`commits?sha=main&path=${encodeURIComponent(FILE)}&per_page=50`)) ?? [];
        for (const c of history) {
            if ((await contractAt(c.sha)) === src.sha256) {
                target = {ref: "main", commit: c.sha};
                break;
            }
        }
    }
    if (target && (target.ref !== src.ref || target.commit !== src.commit) && !(RELEASE_TAG.test(src.ref) && target.ref === "main")) {
        fs.writeFileSync(SOURCE, `${JSON.stringify({repo: REPO, ref: target.ref, commit: target.commit, sha256: src.sha256}, null, 2)}\n`);
        out.repinned = `${target.ref} (${target.commit.slice(0, 12)})`;
    }
    // A release newer than the pin whose contract differs: that's a real update, for a person to review.
    const newest = rels[0];
    const pinned = (target ?? src).commit;
    if (newest && newest.commit !== pinned && (await api(`compare/${pinned}...${newest.commit}`))?.status === "ahead") {
        const sha = await contractAt(newest.commit);
        if (sha !== undefined && sha !== src.sha256) out.update = newest.tag;
    }
    for (const [k, v] of Object.entries(out)) console.log(`${k}=${v}`);
}

const mode = process.argv[2];
const run = {check, release, follow}[mode];
if (!run) {
    console.error("usage: node tools/contract-status.mjs check|release|follow");
    process.exit(2);
}
await run();
