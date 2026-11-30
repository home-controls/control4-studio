// A release goes out as a release candidate first (docs/RELEASING.md), and the release workflow holds a release tag
// to it (.github/workflows/release.yml, its first job): v1.2.3 is refused unless a release candidate tag of the same
// version, v1.2.3-rcN, is on the same commit. A release candidate tag itself needs nothing.
//
// It checks where the tags are, never how long the candidate ran: that is the maintainer's rule.
//
//   node tools/release-candidate.mjs <tag>     run in the repository, checked out at the tag with every tag fetched
import {execFileSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";

const RELEASE = /^v(\d+\.\d+\.\d+)$/;
const CANDIDATE = /^v(\d+\.\d+\.\d+)-rc([1-9]\d*)$/;

const short = (commit) => commit.slice(0, 7);

/**
 * Whether `tag`, on `commit`, may be released, given every tag of the repository as [{name, commit}].
 * Returns {ok, message}: the message says which candidate was found, or what to do.
 */
export function candidateCheck(tag, commit, tags) {
    if (CANDIDATE.test(tag)) return {ok: true, message: `${tag} is a release candidate: it needs none before it`};
    const version = RELEASE.exec(tag)?.[1];
    if (!version) return {ok: false, message: `${tag} isn't a release tag (vX.Y.Z) or a release candidate tag (vX.Y.Z-rcN)`};
    // the tag being released is on this commit: if it isn't among the tags, the candidates wouldn't be either
    if (!tags.some((t) => t.name === tag && t.commit === commit)) {
        return {ok: false, message: `${tag} isn't a tag on this commit (${short(commit)}): check out the tag, with every tag fetched (fetch-depth: 0)`};
    }
    const candidates = tags
        .flatMap((t) => {
            const m = CANDIDATE.exec(t.name);
            return m?.[1] === version ? [{...t, n: Number(m[2])}] : [];
        })
        .sort((a, b) => a.n - b.n);
    const here = candidates.filter((t) => t.commit === commit).at(-1);
    if (here) return {ok: true, message: `${tag}: its release candidate ${here.name} is on the same commit (${short(commit)})`};
    const last = candidates.at(-1);
    const next = `v${version}-rc${(last?.n ?? 0) + 1}`;
    const where = last ? `: ${last.name} is on ${short(last.commit)}, another commit` : "";
    return {
        ok: false,
        message:
            `${tag} has no release candidate on its commit (${short(commit)})${where}. Tag this commit ${next}, try that for an evening, ` +
            "then re-run this run (docs/RELEASING.md)",
    };
}

const git = (dir, ...args) => execFileSync("git", args, {cwd: dir, encoding: "utf8"}).trim();

/** The commit checked out in the repository at `dir`, and each of its tags with the commit it is on. */
export function tagsIn(dir) {
    // an annotated tag is an object of its own: %(*objectname) is the commit it names
    const lines = git(dir, "for-each-ref", "--format=%(refname:short) %(objectname) %(*objectname)", "refs/tags");
    const tags = lines
        .split("\n")
        .filter(Boolean)
        .map((line) => {
            const [name, object, commit] = line.split(" ");
            return {name, commit: commit || object};
        });
    return {commit: git(dir, "rev-parse", "HEAD"), tags};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
    const tag = process.argv[2];
    if (!tag) {
        console.error("usage: node tools/release-candidate.mjs <tag>");
        process.exit(2);
    }
    const {commit, tags} = tagsIn(process.cwd());
    const {ok, message} = candidateCheck(tag, commit, tags);
    console.log(ok ? message : `::error::${message}`);
    process.exit(ok ? 0 : 1);
}
