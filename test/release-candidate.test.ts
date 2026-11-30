// A release tag needs a release candidate tag of its version on the same commit (tools/release-candidate.mjs, the
// release workflow's first job). Checked on lists of tags, then on a git repository made here and thrown away.
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {afterAll, beforeAll, describe, expect, it} from "vitest";

import {candidateCheck, tagsIn} from "../tools/release-candidate.mjs";

const A = "a".repeat(40);
const B = "b".repeat(40);
const on = (commit: string, ...names: string[]) => names.map((name) => ({name, commit}));

describe("a release tag and its release candidate", () => {
    it("passes a release whose candidate is on the same commit, and names the candidate", () => {
        const out = candidateCheck("v1.2.3", A, on(A, "v1.2.3", "v1.2.3-rc1"));
        expect(out).toEqual({ok: true, message: "v1.2.3: its release candidate v1.2.3-rc1 is on the same commit (aaaaaaa)"});
    });

    it("refuses a release with no candidate, and says which tag to make", () => {
        const out = candidateCheck("v1.2.3", A, on(A, "v1.2.3"));
        expect(out.ok).toBe(false);
        expect(out.message).toBe(
            "v1.2.3 has no release candidate on its commit (aaaaaaa). Tag this commit v1.2.3-rc1, try that for an evening, then re-run this run (docs/RELEASING.md)",
        );
    });

    it("refuses a release whose candidates are all on another commit, and says where the last one is", () => {
        const out = candidateCheck("v1.2.3", A, [...on(A, "v1.2.3"), ...on(B, "v1.2.3-rc1", "v1.2.3-rc2")]);
        expect(out.ok).toBe(false);
        expect(out.message).toContain("v1.2.3-rc2 is on bbbbbbb, another commit. Tag this commit v1.2.3-rc3,");
    });

    it("takes the latest of several candidates on the commit, by number", () => {
        const tags = [...on(B, "v1.2.3-rc1"), ...on(A, "v1.2.3", "v1.2.3-rc10", "v1.2.3-rc9")];
        expect(candidateCheck("v1.2.3", A, tags).message).toContain("v1.2.3-rc10 is on the same commit");
    });

    it("doesn't count another version's candidate, or a tag that only looks like one", () => {
        for (const other of ["v1.2.4-rc1", "v1.2.30-rc1", "v1.2.3-rc0", "v1.2.3-rc1x", "v1.2.3-beta1", "1.2.3-rc1"]) {
            expect(candidateCheck("v1.2.3", A, on(A, "v1.2.3", other)).ok, other).toBe(false);
        }
    });

    it("asks nothing of a release candidate tag", () => {
        expect(candidateCheck("v1.2.3-rc1", A, []).ok).toBe(true);
        expect(candidateCheck("v1.2.3-rc2", A, on(B, "v1.2.3-rc1")).ok).toBe(true);
    });

    it("refuses anything that isn't a release or release candidate tag", () => {
        for (const bad of ["1.2.3", "v1.2", "v1.2.3-beta1", "v1.2.3-rc0", "main", ""]) expect(candidateCheck(bad, A, on(A, bad)).ok, bad).toBe(false);
    });

    it("refuses when the release tag itself isn't on the commit: the tags weren't fetched, or another commit is checked out", () => {
        expect(candidateCheck("v1.2.3", A, []).message).toContain("isn't a tag on this commit (aaaaaaa)");
        expect(candidateCheck("v1.2.3", A, on(B, "v1.2.3", "v1.2.3-rc1")).ok).toBe(false);
    });
});

describe("in a git repository", () => {
    let dir: string;
    let git: (...args: string[]) => string;

    beforeAll(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), "release-candidate-"));
        // nothing of this machine's git set-up: no signing, hooks or identity of its own
        const empty = path.join(dir, "gitconfig");
        fs.writeFileSync(empty, "");
        const env = {...process.env, GIT_CONFIG_GLOBAL: empty, GIT_CONFIG_NOSYSTEM: "1"};
        git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test", ...args], {cwd: dir, env, encoding: "utf8"}).trim();
        git("init", "-q");
        git("commit", "-q", "--allow-empty", "-m", "one");
        git("tag", "v1.2.3-rc1");
        git("commit", "-q", "--allow-empty", "-m", "two");
    });
    afterAll(() => fs.rmSync(dir, {recursive: true, force: true}));

    const check = (tag: string) => {
        const {commit, tags} = tagsIn(dir);
        return candidateCheck(tag, commit, tags);
    };

    it("refuses a release tagged after the commit its candidate is on", () => {
        git("tag", "v1.2.3");
        const out = check("v1.2.3");
        expect(out.ok).toBe(false);
        expect(out.message).toContain(`v1.2.3-rc1 is on ${git("rev-parse", "--short=7", "HEAD~1")}, another commit. Tag this commit v1.2.3-rc2,`);
    });

    it("passes it once a candidate is tagged on the same commit, a plain tag or an annotated one", () => {
        git("tag", "-a", "-m", "candidate", "v1.2.3-rc2");
        expect(check("v1.2.3")).toEqual({
            ok: true,
            message: `v1.2.3: its release candidate v1.2.3-rc2 is on the same commit (${git("rev-parse", "--short=7", "HEAD")})`,
        });
        git("tag", "v1.2.3-rc3");
        expect(check("v1.2.3").message).toContain("v1.2.3-rc3 is on the same commit");
    });

    it("reads an annotated release tag as the commit it names", () => {
        git("commit", "-q", "--allow-empty", "-m", "three");
        git("tag", "-a", "-m", "release", "v1.3.0");
        expect(check("v1.3.0").message).toContain("v1.3.0 has no release candidate on its commit");
        git("tag", "v1.3.0-rc1");
        expect(check("v1.3.0").ok).toBe(true);
    });
});
