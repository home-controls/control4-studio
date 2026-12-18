#!/usr/bin/env node
// What the release agent does next (.github/workflows/claude-release.yml, docs/RELEASING.md). It reads main, the tags,
// the open pull requests, the last release candidate's deployment and the bug issues filed since, and answers with one
// step, or none and why:
//
//   pr    open the pull request "Release x.y.z" (version, changelog, build): main has changes Home Assistant installs
//         (control4_studio/, blueprints/, packages/) since the last release, on the weekly run or a run by hand; or
//         main says a version that has no release candidate and no release commit yet; or a bug filed against the
//         last candidate was fixed on main, so the next candidate needs its own release commit. The version: the last
//         release's minor + 1 if a pull request merged since is labelled enhancement, else its patch + 1; a version
//         already under way keeps its number.
//   tag   vX.Y.Z-rcN on the newest "Release x.y.z" commit on main that has no candidate yet; or vX.Y.Z on the last
//         candidate's commit once its deployment was approved and succeeded 24 hours ago or more and no open bug
//         issue filed since names it (its title or text says rc, or the version).
//   none  a release pull request is open and current; a candidate waits for approval, its 24 hours, or a bug; or
//         nothing to release.
//
//   node tools/release-plan.mjs [--cut]                     key=value lines for $GITHUB_OUTPUT (--cut: may start a
//                                                           new version: the weekly run, or a run by hand)
//   node tools/release-plan.mjs changelog <x.y.z> <entry>   puts the file <entry> under "## x.y.z" in the changelog
//
// Reads the git repository it is in (main as origin/main, every tag fetched) and GitHub's API (GH_TOKEN,
// GITHUB_REPOSITORY).
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHANGELOG = path.join(ROOT, "control4_studio", "CHANGELOG.md");
const PLAIN = /^\d+\.\d+\.\d+$/;
const RELEASE_TAG = /^v(\d+\.\d+\.\d+)$/;
const CANDIDATE_TAG = /^v(\d+\.\d+\.\d+)-rc([1-9]\d*)$/;

/** What Home Assistant installs: a change under one of these is a change to release. */
export const SHIPPED = ["control4_studio/", "blueprints/", "packages/"];
/** How long a release candidate is out, after its deployment, before it becomes the release. */
export const SOAK_HOURS = 24;

/** -1, 0 or 1 as version a is older than, the same as or newer than b (both x.y.z). */
export function compareVersions(a, b) {
    const x = a.split(".").map(Number);
    const y = b.split(".").map(Number);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
}

/** The version after `version`: its minor + 1 (patch 0), or its patch + 1. */
export function bump(version, minor) {
    const [major, min, patch] = version.split(".").map(Number);
    return minor ? `${major}.${min + 1}.0` : `${major}.${min}.${patch + 1}`;
}

/** Whether a commit subject is the release commit of `version` ("Release 1.2.3", "Release 1.2.3: …", "Release 1.2.3 (#9)"). */
export function isReleaseCommit(subject, version) {
    return /^Release (\d+\.\d+\.\d+)\b/.exec(subject)?.[1] === version;
}

/** Whether an issue's text names a release candidate of `version`: "rc", "rc2", or the version itself. */
export function namesCandidate(text, version) {
    return /\brc\d*\b/i.test(text) || text.includes(version);
}

/** The pull request numbers in squash-merge subjects ("… (#123)"), oldest first. */
export function pullNumbers(commits) {
    return commits.flatMap((c) => {
        const n = /\(#(\d+)\)\s*$/.exec(c.subject)?.[1];
        return n ? [Number(n)] : [];
    });
}

/**
 * The release candidates of `version` among `tags` that are on `commits` (main since the last release, oldest first),
 * by number, each with where its commit is in that list.
 */
export function candidatesOf(version, tags, commits) {
    const index = new Map(commits.map((c, i) => [c.sha, i]));
    return tags
        .flatMap((t) => {
            const m = CANDIDATE_TAG.exec(t.name);
            return m?.[1] === version && index.has(t.commit) ? [{tag: t.name, n: Number(m[2]), commit: t.commit, at: index.get(t.commit)}] : [];
        })
        .sort((a, b) => a.n - b.n);
}

/**
 * The next step, from the state gather() reads:
 *   version    what main's config.yaml says
 *   released   the last release on main, {version, commit}, or undefined
 *   commits    main's commits since it, oldest first: {sha, subject, shipped, labels?}
 *   tags       every tag, {name, commit}
 *   openPr     the open "Release x.y.z" pull request into main, {number, branch, bot, current}, or undefined
 *   candidate  for the last candidate of a version under way: {deployment: {state, at} | undefined, bugs: [{number,
 *              open, fixed}]}, the bug issues filed since it was deployed that name it
 *   cut        whether a new version may start (the weekly run, or a run by hand)
 *   now        a Date
 * Returns {action: "none" | "pr" | "tag", reason, …}: a pr has version, branch, previous, prs and replace (an open
 * pull request of the agent's that it updates or closes); a tag has tag and commit.
 */
export function decide(s) {
    const V = s.version;
    const R = s.released?.version;
    const none = (reason) => ({action: "none", reason});
    if (!PLAIN.test(V)) return none(`main's config.yaml says version "${V}", not x.y.z`);
    if (R && compareVersions(V, R) < 0) return none(`main says ${V}, older than the last release v${R}: fix the version files`);
    if (s.openPr && (!s.openPr.bot || s.openPr.current)) {
        return none(
            s.openPr.bot
                ? `the release pull request #${s.openPr.number} is open: it merges once CI passes`
                : `the release pull request #${s.openPr.number} was opened by hand: it is left to the maintainer`,
        );
    }
    const pr = (version, reason) => ({
        action: "pr",
        reason,
        version,
        branch: `release-${version}`,
        previous: R ? `v${R}` : "",
        prs: pullNumbers(s.commits),
        replace: s.openPr?.number,
    });
    const tag = (name, commit, reason) => ({action: "tag", reason, version: V, tag: name, commit});

    if (!R || compareVersions(V, R) > 0) {
        // a version under way: its release commit, its candidates, then the release
        const latest = candidatesOf(V, s.tags, s.commits).at(-1);
        const releaseAt = s.commits.findLastIndex((c) => isReleaseCommit(c.subject, V));
        if (releaseAt >= 0 && (!latest || releaseAt > latest.at)) {
            const next = `v${V}-rc${(latest?.n ?? 0) + 1}`;
            return tag(next, s.commits[releaseAt].sha, `"${s.commits[releaseAt].subject}" has no release candidate yet: ${next}`);
        }
        if (!latest) return pr(V, `main says ${V}, which has no release commit yet`);
        const deployment = s.candidate?.deployment;
        if (!deployment) return none(`${latest.tag} hasn't reached its deployment: see its Release run (re-run it if it failed)`);
        if (deployment.state !== "success") {
            return none(
                ["waiting", "queued", "pending", "in_progress"].includes(deployment.state)
                    ? `${latest.tag} waits for the maintainer to approve its deployment (release-candidate)`
                    : `${latest.tag}'s deployment ended ${deployment.state}: re-run its Release run`,
            );
        }
        const bugs = s.candidate?.bugs ?? [];
        const open = bugs.filter((b) => b.open).map((b) => `#${b.number}`);
        if (open.length)
            return none(`${latest.tag} has open bug issues filed since it was deployed: ${open.join(", ")}. A fix for them makes the next candidate`);
        const fixed = bugs.filter((b) => b.fixed).map((b) => `#${b.number}`);
        if (fixed.length && s.commits.slice(latest.at + 1).some((c) => c.shipped)) {
            return pr(V, `${fixed.join(", ")}, filed against ${latest.tag}, closed with main changed since: the next candidate, v${V}-rc${latest.n + 1}`);
        }
        const hours = Math.floor((s.now.getTime() - new Date(deployment.at).getTime()) / 3600e3);
        if (hours < SOAK_HOURS) return none(`${latest.tag} has been out ${hours} h: it becomes v${V} after ${SOAK_HOURS} h`);
        return tag(`v${V}`, latest.commit, `${latest.tag} has been out ${hours} h and no open bug issue names it`);
    }

    // main says the last release: anything Home Assistant installs that changed since is a new version
    const shipped = s.commits.filter((c) => c.shipped);
    if (!shipped.length) return none(`nothing Home Assistant installs has changed since v${R}`);
    if (!s.cut) return none(`${shipped.length} change(s) since v${R} wait for the weekly run (Mondays) or a run by hand`);
    const next = bump(
        R,
        s.commits.some((c) => c.labels?.includes("enhancement")),
    );
    return pr(next, `${shipped.length} change(s) since v${R}, Home Assistant installs them: ${next}`);
}

/** The changelog with `entry` as the text under "## <version>": that section replaced, else a new one on top. */
export function withChangelogEntry(changelog, version, entry) {
    const text = changelog.replace(/\r\n/g, "\n");
    const section = `## ${version}\n\n${entry.replace(/\r\n/g, "\n").trim()}\n\n`;
    const heading = new RegExp(`^## ${version.replace(/\./g, "\\.")}[ \\t]*\\n[\\s\\S]*?(?=^## |(?![\\s\\S]))`, "m");
    if (heading.test(text)) return `${text.replace(heading, section).trimEnd()}\n`;
    const first = text.search(/^## /m);
    if (first < 0) return `${text.trimEnd()}\n\n${section.trimEnd()}\n`;
    return text.slice(0, first) + section + text.slice(first);
}

// ---- reading the repository and GitHub

const git = (...args) => execFileSync("git", args, {cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024}).trim();

async function api(repo, route) {
    const headers = {Accept: "application/vnd.github+json", "User-Agent": "control4-studio-release-plan", "X-GitHub-Api-Version": "2022-11-28"};
    if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
    const res = await fetch(`https://api.github.com/repos/${repo}/${route}`, {headers});
    if (!res.ok) throw new Error(`GitHub ${route}: HTTP ${res.status}`);
    return res.json();
}

async function search(q) {
    const headers = {Accept: "application/vnd.github+json", "User-Agent": "control4-studio-release-plan"};
    if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
    const res = await fetch(`https://api.github.com/search/issues?${new URLSearchParams({q, per_page: "100"})}`, {headers});
    if (!res.ok) throw new Error(`GitHub search: HTTP ${res.status}`);
    return (await res.json()).items ?? [];
}

/** Everything decide() reads, from the checkout (main as `main`) and GitHub. */
export async function gather({repo, main = "origin/main", cut = false, now = new Date()}) {
    const version = /^version:\s*"([^"]*)"/m.exec(git("show", `${main}:control4_studio/config.yaml`))?.[1] ?? "";
    const tags = git("for-each-ref", "--format=%(refname:short) %(objectname) %(*objectname)", "refs/tags")
        .split("\n")
        .filter(Boolean)
        .map((line) => {
            const [name, object, commit] = line.split(" ");
            return {name, commit: commit || object};
        });
    const onMain = (commit) => {
        try {
            git("merge-base", "--is-ancestor", commit, main);
            return true;
        } catch {
            return false;
        }
    };
    const released = tags
        .flatMap((t) => {
            const v = RELEASE_TAG.exec(t.name)?.[1];
            return v ? [{version: v, commit: t.commit}] : [];
        })
        .sort((a, b) => compareVersions(b.version, a.version))
        .find((r) => onMain(r.commit));

    // main since the last release, oldest first, each commit with the files it changed
    const log = git("log", "--reverse", "--format=%x1e%H%x1f%s", "--name-only", released ? `${released.commit}..${main}` : main);
    const commits = log
        .split("\x1e")
        .filter((chunk) => chunk.trim())
        .map((chunk) => {
            const [head, ...files] = chunk.trim().split("\n");
            const [sha, subject] = head.split("\x1f");
            return {sha, subject, shipped: files.some((f) => SHIPPED.some((p) => f.startsWith(p)))};
        });
    for (const c of commits) {
        const n = pullNumbers([c])[0];
        if (n) c.labels = ((await api(repo, `issues/${n}`)).labels ?? []).map((l) => l.name);
    }

    const head = git("rev-parse", main);
    const pulls = await api(repo, "pulls?state=open&base=main&per_page=100");
    const open = pulls.find((p) => /^Release \d+\.\d+\.\d+/.test(p.title));
    let openPr;
    if (open) {
        const cmp = await api(repo, `compare/${head}...${open.head.sha}`);
        openPr = {number: open.number, branch: open.head.ref, bot: open.user?.type === "Bot", current: cmp.behind_by === 0};
    }

    let candidate;
    if (PLAIN.test(version) && (!released || compareVersions(version, released.version) > 0)) {
        const latest = candidatesOf(version, tags, commits).at(-1);
        if (latest) {
            const [dep] = await api(repo, `deployments?ref=${encodeURIComponent(latest.tag)}&per_page=1`);
            let deployment;
            if (dep) {
                const [status] = await api(repo, `deployments/${dep.id}/statuses?per_page=1`);
                deployment = {state: status?.state ?? "pending", at: status?.created_at ?? dep.created_at};
            }
            let bugs = [];
            if (deployment?.state === "success") {
                const since = `${deployment.at.slice(0, 19)}+00:00`;
                bugs = (await search(`repo:${repo} is:issue label:bug created:>=${since}`))
                    .filter((i) => namesCandidate(`${i.title}\n${i.body ?? ""}`, version))
                    .map((i) => ({number: i.number, open: i.state === "open", fixed: i.state === "closed" && i.state_reason === "completed"}));
            }
            candidate = {deployment, bugs};
        }
    }
    return {version, released, commits, tags, openPr, candidate, cut, now};
}

async function main(argv) {
    if (argv[0] === "changelog") {
        const [, version, entryFile] = argv;
        if (!PLAIN.test(version ?? "") || !entryFile) {
            console.error("usage: node tools/release-plan.mjs changelog <x.y.z> <entry file>");
            return 2;
        }
        fs.writeFileSync(CHANGELOG, withChangelogEntry(fs.readFileSync(CHANGELOG, "utf8"), version, fs.readFileSync(entryFile, "utf8")));
        console.log(`${path.relative(ROOT, CHANGELOG)}: ## ${version}`);
        return 0;
    }
    if (argv.some((a) => a !== "--cut")) {
        console.error("usage: node tools/release-plan.mjs [--cut] | changelog <x.y.z> <entry file>");
        return 2;
    }
    const repo = process.env.GITHUB_REPOSITORY ?? "home-controls/control4-studio";
    const step = decide(await gather({repo, cut: argv.includes("--cut")}));
    const out = {...step, prs: step.prs?.join(" "), replace: step.replace ?? ""};
    for (const [k, v] of Object.entries(out)) if (v !== undefined) console.log(`${k}=${String(v).replace(/\n/g, " ")}`);
    return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
