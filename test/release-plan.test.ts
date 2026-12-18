// What the release agent does next (tools/release-plan.mjs, .github/workflows/claude-release.yml): a release pull
// request, a candidate tag, the release tag, or nothing and why. Checked on states written out here.
import {describe, expect, it} from "vitest";

import type {Commit, PlanState} from "../tools/release-plan.mjs";
import {bump, candidatesOf, compareVersions, decide, isReleaseCommit, namesCandidate, pullNumbers, withChangelogEntry} from "../tools/release-plan.mjs";

const NOW = new Date("2026-12-20T15:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600e3).toISOString();
const sha = (n: number) => n.toString(16).padStart(40, "0");

/** A commit on main: shipped unless it says otherwise. */
const commit = (n: number, subject: string, more: Partial<Commit> = {}): Commit => ({sha: sha(n), subject, shipped: true, ...more});

function state(more: Partial<PlanState> = {}): PlanState {
    return {version: "0.8.4", released: {version: "0.8.4", commit: sha(100)}, commits: [], tags: [], cut: true, now: NOW, ...more};
}

describe("versions", () => {
    it("compares and bumps x.y.z", () => {
        expect(compareVersions("0.10.0", "0.9.9")).toBe(1);
        expect(compareVersions("0.8.4", "0.8.4")).toBe(0);
        expect(compareVersions("0.8.4", "1.0.0")).toBe(-1);
        expect(bump("0.8.4", false)).toBe("0.8.5");
        expect(bump("0.8.4", true)).toBe("0.9.0");
    });

    it("knows a release commit by its subject, and the pull request by its number", () => {
        expect(isReleaseCommit("Release 0.9.0 (#140)", "0.9.0")).toBe(true);
        expect(isReleaseCommit("Release 0.9.0: what's new (#140)", "0.9.0")).toBe(true);
        expect(isReleaseCommit("Release 0.9.01 (#140)", "0.9.0")).toBe(false);
        expect(isReleaseCommit("Release: a release tag needs a candidate (#94)", "0.9.0")).toBe(false);
        expect(pullNumbers([{subject: "Fix (#12)"}, {subject: "No number"}, {subject: "Two (#3) (#14)"}])).toEqual([12, 14]);
    });

    it("takes an issue as naming a candidate when it says rc or the version", () => {
        expect(namesCandidate("Broken on the RC", "0.9.0")).toBe(true);
        expect(namesCandidate("since rc2 the list is empty", "0.9.0")).toBe(true);
        expect(namesCandidate("0.9.0 crashes on save", "0.9.0")).toBe(true);
        expect(namesCandidate("the source of the error", "0.9.0")).toBe(false);
    });

    it("finds a version's candidates on main only, by number", () => {
        const commits = [commit(1, "a"), commit(2, "b")];
        const tags = [
            {name: "v0.9.0-rc2", commit: sha(2)},
            {name: "v0.9.0-rc1", commit: sha(1)},
            {name: "v0.9.0-rc3", commit: sha(99)},
            {name: "v0.8.5-rc1", commit: sha(2)},
        ];
        expect(candidatesOf("0.9.0", tags, commits).map((c) => [c.tag, c.at])).toEqual([
            ["v0.9.0-rc1", 0],
            ["v0.9.0-rc2", 1],
        ]);
    });
});

describe("a new version", () => {
    it("starts with a release pull request when Home Assistant would get something new", () => {
        const step = decide(state({commits: [commit(1, "Fix the list (#130)", {labels: ["bug"]}), commit(2, "Docs (#131)", {shipped: false})]}));
        expect(step).toMatchObject({action: "pr", version: "0.8.5", branch: "release-0.8.5", previous: "v0.8.4", prs: [130, 131]});
    });

    it("is a minor version when a pull request since is labelled enhancement", () => {
        const step = decide(
            state({commits: [commit(1, "Fix (#130)", {labels: ["bug"]}), commit(2, "Report a problem (#132)", {labels: ["enhancement", "autonomy"]})]}),
        );
        expect(step).toMatchObject({action: "pr", version: "0.9.0"});
    });

    it("isn't made for changes Home Assistant doesn't install", () => {
        const step = decide(state({commits: [commit(1, "ci: bump (#110)", {shipped: false})]}));
        expect(step).toEqual({action: "none", reason: "nothing Home Assistant installs has changed since v0.8.4"});
    });

    it("waits for the weekly run or a run by hand", () => {
        const step = decide(state({cut: false, commits: [commit(1, "Fix (#130)")]}));
        expect(step.action).toBe("none");
        expect(step.reason).toContain("wait for the weekly run");
    });

    it("leaves an open release pull request alone while it is current, and one opened by hand always", () => {
        const commits = [commit(1, "Fix (#130)")];
        expect(decide(state({commits, openPr: {number: 140, branch: "release-0.8.5", bot: true, current: true}})).reason).toBe(
            "the release pull request #140 is open: it merges once CI passes",
        );
        expect(decide(state({commits, openPr: {number: 140, branch: "release-0.8.5", bot: false, current: false}})).reason).toContain("opened by hand");
    });

    it("redoes its own release pull request once main has moved on", () => {
        const step = decide(state({commits: [commit(1, "Fix (#130)")], openPr: {number: 140, branch: "release-0.8.5", bot: true, current: false}}));
        expect(step).toMatchObject({action: "pr", version: "0.8.5", replace: 140});
    });

    it("refuses a version older than the last release", () => {
        expect(decide(state({version: "0.8.3"})).reason).toContain("older than the last release v0.8.4");
    });
});

describe("a version under way", () => {
    const merged = [commit(1, "Report a problem (#132)", {labels: ["enhancement"]}), commit(2, "Release 0.9.0 (#140)")];

    it("tags the release commit as the first candidate", () => {
        expect(decide(state({version: "0.9.0", commits: merged}))).toMatchObject({action: "tag", tag: "v0.9.0-rc1", commit: sha(2)});
    });

    it("takes a release pull request made by hand ('Release x.y.z: …') the same way, even with commits after it", () => {
        const commits = [commit(1, "Release 0.9.0: the agents (#150)"), commit(2, "Fix (#151)")];
        expect(decide(state({version: "0.9.0", commits}))).toMatchObject({action: "tag", tag: "v0.9.0-rc1", commit: sha(1)});
    });

    it("opens the release pull request for a version main says without a release commit", () => {
        const step = decide(state({version: "0.9.0", commits: [commit(1, "Bump to 0.9.0 (#150)")]}));
        expect(step).toMatchObject({action: "pr", version: "0.9.0", branch: "release-0.9.0"});
    });

    const rc1 = {tags: [{name: "v0.9.0-rc1", commit: sha(2)}], version: "0.9.0", commits: merged};

    it("waits while the candidate's deployment waits for approval, or hasn't started", () => {
        expect(decide(state({...rc1, candidate: {deployment: {state: "waiting", at: hoursAgo(30)}, bugs: []}})).reason).toBe(
            "v0.9.0-rc1 waits for the maintainer to approve its deployment (release-candidate)",
        );
        expect(decide(state({...rc1, candidate: {bugs: []}})).reason).toContain("hasn't reached its deployment");
        expect(decide(state({...rc1, candidate: {deployment: {state: "failure", at: hoursAgo(30)}, bugs: []}})).reason).toContain("ended failure");
    });

    it("waits 24 hours after the candidate was deployed", () => {
        const step = decide(state({...rc1, candidate: {deployment: {state: "success", at: hoursAgo(23.5)}, bugs: []}}));
        expect(step).toEqual({action: "none", reason: "v0.9.0-rc1 has been out 23 h: it becomes v0.9.0 after 24 h"});
    });

    it("then tags the release on the candidate's commit, whatever merged since", () => {
        const commits = [...merged, commit(3, "Unrelated feature (#141)", {labels: ["enhancement"]})];
        const step = decide(
            state({...rc1, commits, candidate: {deployment: {state: "success", at: hoursAgo(25)}, bugs: [{number: 160, open: false, fixed: false}]}}),
        );
        expect(step).toMatchObject({action: "tag", tag: "v0.9.0", commit: sha(2)});
    });

    it("holds the release while a bug filed since names the candidate", () => {
        const step = decide(state({...rc1, candidate: {deployment: {state: "success", at: hoursAgo(48)}, bugs: [{number: 161, open: true, fixed: false}]}}));
        expect(step.action).toBe("none");
        expect(step.reason).toContain("#161");
    });

    it("makes the next candidate when that bug was fixed on main", () => {
        const commits = [...merged, commit(3, "Fix the crash (#162)")];
        const candidate = {deployment: {state: "success", at: hoursAgo(48)}, bugs: [{number: 161, open: false, fixed: true}]};
        const step = decide(state({...rc1, commits, candidate}));
        expect(step).toMatchObject({action: "pr", version: "0.9.0", branch: "release-0.9.0"});
        expect(step.reason).toContain("v0.9.0-rc2");
        // merged, its release commit becomes rc2
        const after = [...commits, commit(4, "Release 0.9.0 (#163)")];
        expect(decide(state({...rc1, commits: after, candidate}))).toMatchObject({action: "tag", tag: "v0.9.0-rc2", commit: sha(4)});
    });
});

describe("the changelog entry", () => {
    const changelog = "# Changelog\n\n## 0.8.4\n\nA fix.\n\n## 0.8.3\n\nThree devices.\n";

    it("goes on top as a new section", () => {
        expect(withChangelogEntry(changelog, "0.9.0", "The agents.\n\n- **One.** Two.\n")).toBe(
            "# Changelog\n\n## 0.9.0\n\nThe agents.\n\n- **One.** Two.\n\n## 0.8.4\n\nA fix.\n\n## 0.8.3\n\nThree devices.\n",
        );
    });

    it("replaces the section of a version that has one, the next candidate's", () => {
        const once = withChangelogEntry(changelog, "0.9.0", "First.");
        expect(withChangelogEntry(once, "0.9.0", "First, and a fix.")).toBe(withChangelogEntry(changelog, "0.9.0", "First, and a fix."));
        expect(withChangelogEntry(changelog, "0.8.3", "Four devices.")).toBe("# Changelog\n\n## 0.8.4\n\nA fix.\n\n## 0.8.3\n\nFour devices.\n");
    });
});
