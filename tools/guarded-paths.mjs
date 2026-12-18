#!/usr/bin/env node
// Says whether a change touches a path Claude must not merge on its own (.github/guarded-paths.txt, and
// docs/plans/autonomy.md). The review and fix workflows run it on a pull request's diff: a hit labels the pull request
// needs-maintainer, and auto-merge stays off.
//
//   node tools/guarded-paths.mjs <base>..<head>     the files changed between two commits (as a pull request's diff)
//   node tools/guarded-paths.mjs --files a b …      these file names (no diff: config.yaml's version exception can't apply)
//
// Prints each guarded file, one per line. Exit 0 none, 1 some, 2 bad usage.
//
// Two exceptions, both so the release pull request can merge on its own: control4_studio/config.yaml is guarded
// unless only its `version:` line changed, and package.json likewise for its `"version":` line (package-lock.json
// then changes only its own two version lines, which is allowed the same way).
import {spawnSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIST = path.join(ROOT, ".github", "guarded-paths.txt");

/** Files whose change is allowed when every changed line is a version line, by the pattern a version line matches. */
export const VERSION_ONLY = {
    "control4_studio/config.yaml": /^version: *"[^"]*"\s*$/,
    "package.json": /^ {2}"version": *"[^"]*",\s*$/,
    "package-lock.json": /^ {2}(?: {4})?"version": *"[^"]*",\s*$/,
};

/** The patterns in the list's text: one per line, # comments and blank lines skipped, each as a RegExp. */
export function parseList(text) {
    const out = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const re = line
            .split("/**")
            .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*"))
            .join("(?:/.*)?");
        out.push(new RegExp(`^${re}$`));
    }
    return out;
}

/** Whether `file` (a repository path with forward slashes) matches one of `patterns`. */
export function isGuarded(file, patterns) {
    return patterns.some((re) => re.test(file));
}

/** Whether a unified diff of one file changes only lines `versionLine` matches (and changes something). */
export function onlyVersionChanged(diff, versionLine) {
    const changed = diff
        .split("\n")
        .filter((l) => (l.startsWith("+") || l.startsWith("-")) && !l.startsWith("+++") && !l.startsWith("---"))
        .map((l) => l.slice(1));
    return changed.length > 0 && changed.every((l) => versionLine.test(l));
}

/** The guarded files among `files`; `diffOf(file)` gives a file's diff, or undefined when there is none to read. */
export function guardedFiles(files, patterns, diffOf = () => undefined) {
    return files.filter((file) => {
        if (!isGuarded(file, patterns)) return false;
        const versionLine = VERSION_ONLY[file];
        const diff = versionLine && diffOf(file);
        return !(diff && onlyVersionChanged(diff, versionLine));
    });
}

function git(...args) {
    const r = spawnSync("git", args, {cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024});
    if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr.trim()}`);
    return r.stdout;
}

function main(argv) {
    const patterns = parseList(fs.readFileSync(LIST, "utf8"));
    let files;
    let diffOf;
    if (argv[0] === "--files" && argv.length > 1) {
        files = argv.slice(1).map((f) => f.replace(/\\/g, "/"));
    } else if (argv.length === 1 && /^\S*[^.]\.\.[^.]\S*$/.test(argv[0])) {
        const range = argv[0];
        files = git("diff", "--name-only", "--no-renames", range).split("\n").filter(Boolean);
        diffOf = (file) => git("diff", "--unified=0", "--no-renames", range, "--", file);
    } else {
        console.error("usage: node tools/guarded-paths.mjs <base>..<head> | --files <file>…");
        return 2;
    }
    const hits = guardedFiles(files, patterns, diffOf);
    for (const f of hits) console.log(f);
    return hits.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
