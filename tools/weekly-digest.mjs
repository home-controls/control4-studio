#!/usr/bin/env node
// The weekly digest (.github/workflows/weekly-digest.yml, docs/plans/autonomy.md): one issue, "Week of <date>", that
// says what the agents and everyone else did in the last seven days and what waits for the maintainer. No Claude: it
// asks GitHub's API and writes the list.
//
//   node tools/weekly-digest.mjs [--repo owner/name] [--days 7] [--out body.md]
//
// Prints the issue's title; writes its body to --out (else prints it after the title). Reads GH_TOKEN (the workflow's
// GITHUB_TOKEN) and GITHUB_REPOSITORY. The workflow privacy-checks the body, files it and closes the previous digest.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

/** The label every digest has, which the workflow uses to find the previous one. */
export const DIGEST_LABEL = "digest";

/** "Week of <the first day it covers>", as YYYY-MM-DD in UTC. */
export function weekTitle(since) {
    return `Week of ${since.toISOString().slice(0, 10)}`;
}

/** Text from someone else, made safe for one list line: on one line, and an @name that mentions nobody. */
export function plain(text) {
    return String(text ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/@(?=[A-Za-z0-9])/g, "@​");
}

const day = (iso) => (iso ? iso.slice(0, 10) : "");

/** One issue or pull request as a list line: #12 Title (label, label) and what the caller adds. */
function itemLine(item, extra = "") {
    const labels = item.labels?.length ? ` (${item.labels.join(", ")})` : "";
    return `- #${item.number} ${plain(item.title)}${labels}${extra}`;
}

/** A list section's lines, or "Nothing." when it is empty, with a line for what didn't fit. */
function listLines({items, total}, line, search) {
    if (!items.length) return ["Nothing."];
    const out = items.map(line);
    if (total > items.length) out.push(`- …and ${total - items.length} more: ${search}`);
    return out;
}

/**
 * The digest as {title, body}, from what gather() found. Every list is {items, total, search}: total is GitHub's count
 * (more than the items when the search was cut short), search the address that lists them all.
 */
export function formatDigest(d) {
    const {repo, since, until} = d;
    const reason = (item) => (item.stateReason === "not_planned" ? ", not planned" : item.stateReason === "duplicate" ? ", duplicate" : "");
    const into = (item) => (item.base && item.base !== d.defaultBranch ? `, into ${item.base}` : "");
    const lines = [
        `What happened in ${repo} from ${day(since.toISOString())} to ${day(until.toISOString())} (UTC), and what waits for the maintainer.`,
        "This issue was opened by the weekly digest workflow; the next one closes it.",
        "",
        "## Waiting for the maintainer",
        "",
        "**Deployments to approve** (the run's page, Review deployments):",
        "",
        ...(d.waiting.length ? d.waiting.map((r) => `- [${plain(r.name)}: ${plain(r.ref)}](${r.url}), waiting since ${day(r.since)}`) : ["Nothing."]),
        "",
        "**Labelled `needs-maintainer`:**",
        "",
        ...listLines(d.needsMaintainer, (i) => itemLine(i, i.isPr ? ", pull request" : ""), d.needsMaintainer.search),
        "",
        "**Labelled `needs-info`** (waiting for the person who opened it):",
        "",
        ...listLines(d.needsInfo, (i) => itemLine(i, i.isPr ? ", pull request" : ""), d.needsInfo.search),
        "",
        `## Merged (${d.merged.total})`,
        "",
        ...listLines(d.merged, (i) => itemLine(i, into(i)), d.merged.search),
        "",
        `## Released (${d.releases.length})`,
        "",
        ...(d.releases.length
            ? d.releases.map((r) => `- [${plain(r.name || r.tag)}](${r.url})${r.prerelease ? ", release candidate" : ""}, ${day(r.published)}`)
            : ["Nothing."]),
        "",
        `## Issues opened (${d.opened.total})`,
        "",
        ...listLines(d.opened, (i) => itemLine(i, i.closed ? ", closed since" : ""), d.opened.search),
        "",
        `## Issues closed (${d.closed.total})`,
        "",
        ...listLines(d.closed, (i) => itemLine(i, reason(i)), d.closed.search),
        "",
    ];
    return {title: weekTitle(since), body: lines.join("\n")};
}

// ---- GitHub

const API = "https://api.github.com";

async function get(route) {
    const headers = {Accept: "application/vnd.github+json", "User-Agent": "control4-studio-weekly-digest", "X-GitHub-Api-Version": "2022-11-28"};
    if (process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GH_TOKEN}`;
    const res = await fetch(`${API}/${route}`, {headers});
    if (!res.ok) throw new Error(`GitHub ${route}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.json();
}

/** GitHub's search syntax for a time: 2026-12-11T07:00:00+00:00. */
const searchTime = (date) => `${date.toISOString().slice(0, 19)}+00:00`;

/** Issues and pull requests matching a search, as list items; at most 100 of them, with the total. */
async function search(repo, query) {
    const q = `repo:${repo} ${query}`;
    const found = await get(`search/issues?${new URLSearchParams({q, per_page: "100", sort: "created", order: "asc"})}`);
    return {
        total: found.total_count,
        search: `https://github.com/${repo}/issues?${new URLSearchParams({q: query})}`,
        items: found.items.map((i) => ({
            number: i.number,
            title: i.title,
            labels: (i.labels ?? []).map((l) => l.name),
            isPr: Boolean(i.pull_request),
            closed: i.state === "closed",
            stateReason: i.state_reason ?? undefined,
        })),
    };
}

/** Everything the digest lists, for the `days` before `until`. */
export async function gather(repo, until = new Date(), days = 7) {
    const since = new Date(until.getTime() - days * 24 * 3600 * 1000);
    const from = searchTime(since);
    const info = await get(`repos/${repo}`);
    const merged = await search(repo, `is:pr is:merged merged:>=${from}`);
    // the base branch isn't in a search result: ask for it where a merged pull request went elsewhere than main
    for (const item of merged.items) item.base = (await get(`repos/${repo}/pulls/${item.number}`)).base?.ref;
    const releases = ((await get(`repos/${repo}/releases?per_page=30`)) ?? [])
        .filter((r) => !r.draft && r.published_at && new Date(r.published_at) >= since)
        .map((r) => ({tag: r.tag_name, name: r.name, url: r.html_url, prerelease: r.prerelease, published: r.published_at}))
        .reverse();
    const waiting = ((await get(`repos/${repo}/actions/runs?status=waiting&per_page=50`)).workflow_runs ?? []).map((r) => ({
        name: r.name,
        ref: r.head_branch ?? "",
        url: r.html_url,
        since: r.created_at,
    }));
    return {
        repo,
        defaultBranch: info.default_branch,
        since,
        until,
        merged,
        releases,
        waiting,
        opened: await search(repo, `is:issue created:>=${from} -label:${DIGEST_LABEL}`),
        closed: await search(repo, `is:issue closed:>=${from} -label:${DIGEST_LABEL}`),
        needsMaintainer: await search(repo, "is:open label:needs-maintainer"),
        needsInfo: await search(repo, "is:open label:needs-info"),
    };
}

async function main(argv) {
    let repo = process.env.GITHUB_REPOSITORY;
    let days = 7;
    let out;
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--repo") repo = argv[++i];
        else if (argv[i] === "--days") days = Number(argv[++i]);
        else if (argv[i] === "--out") out = argv[++i];
        else throw new Error(`unknown argument ${argv[i]}`);
    }
    if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !(days > 0)) {
        console.error("usage: node tools/weekly-digest.mjs [--repo owner/name] [--days 7] [--out body.md]");
        return 2;
    }
    const {title, body} = formatDigest(await gather(repo, new Date(), days));
    if (out) {
        fs.writeFileSync(out, body);
        console.log(title);
    } else {
        console.log(`${title}\n\n${body}`);
    }
    return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
