// What let release 0.9.1 get stuck, twice: a pull request a workflow opens has its runs held by GitHub
// (tools/start-held-runs.mjs starts them), and claude-code-action refuses a run a tag's push started (release.yml
// starts itself again with workflow_dispatch).
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";
import {parse} from "yaml";

import {startHeldRuns, type WorkflowRun} from "../tools/start-held-runs.mjs";

const REPO = "home-controls/control4-studio";
const BRANCH = "release-1.2.3";
const COMMIT = "a".repeat(40);

const run = (id: number, name: string, more: Partial<WorkflowRun> = {}): WorkflowRun => ({
    id,
    name,
    event: "pull_request",
    head_branch: BRANCH,
    conclusion: "action_required",
    head_repository: {full_name: REPO},
    ...more,
});

/** GitHub, whose nth look at the commit's runs is `looks[n]` (the last one from then on); a run approved is held no more. */
function fake(looks: WorkflowRun[][], refuse = false) {
    const approved: number[] = [];
    const dispatched: string[] = [];
    let look = 0;
    const github = {
        runs: async () => (looks[Math.min(look++, looks.length - 1)] ?? []).map((r) => (approved.includes(r.id) ? {...r, conclusion: null} : r)),
        approve: async (id: number) => {
            if (refuse) throw new Error("HTTP 403");
            approved.push(id);
        },
        dispatchCi: async (branch: string) => dispatched.push(branch),
    };
    const start = () => startHeldRuns({repo: REPO, branch: BRANCH, commit: COMMIT, github, wait: async () => {}, tries: 6});
    return {approved, dispatched, start};
}

describe("the runs held on a workflow's own pull request", () => {
    it("are started once each, also when they appear one after the other", async () => {
        const gh = fake([[], [run(1, "CI")], [run(1, "CI"), run(2, "Claude review")]]);
        expect(await gh.start()).toEqual(["CI", "Claude review"]);
        expect(gh.approved).toEqual([1, 2]);
        expect(gh.dispatched).toEqual([]);
    });

    it("are left alone when they are a fork's, another branch's or another event's", async () => {
        const gh = fake([
            [
                run(1, "CI"),
                run(2, "CI", {head_repository: {full_name: "someone/control4-studio"}}),
                run(3, "CI", {head_repository: null}),
                run(4, "CI", {head_branch: "other"}),
                run(5, "CI", {event: "push"}),
            ],
        ]);
        await gh.start();
        expect(gh.approved).toEqual([1]);
    });

    it("are left alone when GitHub started them itself", async () => {
        const gh = fake([[run(1, "CI", {conclusion: null})]]);
        expect(await gh.start()).toEqual([]);
        expect(gh.dispatched).toEqual([]);
    });

    it("have CI started in their place when GitHub makes none", async () => {
        const gh = fake([[]]);
        expect(await gh.start()).toEqual([]);
        expect(gh.dispatched).toEqual([BRANCH]);
    });

    it("fail the workflow when GitHub refuses to start them", async () => {
        await expect(fake([[run(1, "CI")]], true).start()).rejects.toThrow("HTTP 403");
    });
});

interface Job {
    needs?: string | string[];
    if?: string;
    permissions?: Record<string, string>;
    steps?: {uses?: string; run?: string; with?: Record<string, unknown>}[];
}
interface Workflow {
    on: Record<string, unknown>;
    jobs: Record<string, Job>;
}
const DIR = path.resolve(__dirname, "..", ".github", "workflows");
const workflows = fs.readdirSync(DIR).map((file) => [file, parse(fs.readFileSync(path.join(DIR, file), "utf8")) as Workflow] as const);

describe("the workflows", () => {
    it.each(workflows)("%s starts what GitHub holds on each pull request it opens", (_file, {jobs}) => {
        for (const step of Object.values(jobs).flatMap((j) => j.steps ?? [])) {
            if (!step.run?.includes("gh pr create")) continue;
            const after = step.run.slice(step.run.lastIndexOf("gh pr create"));
            expect(after).toContain("node tools/start-held-runs.mjs");
        }
    });

    it.each(workflows)("%s never runs Claude on a push, which claude-code-action refuses", (_file, {on, jobs}) => {
        if (!("push" in on)) return;
        const ancestors = (name: string): string[] => [name, ...[jobs[name].needs ?? []].flat().flatMap(ancestors)];
        for (const [name, job] of Object.entries(jobs)) {
            if (!job.steps?.some((s) => s.uses?.startsWith("anthropics/claude-code-action@"))) continue;
            expect(
                ancestors(name).some((a) => jobs[a].if === "github.event_name != 'push'"),
                name,
            ).toBe(true);
        }
    });

    const runOf = (job: Job) => (job.steps ?? []).map((s) => s.run ?? `uses ${s.uses}`).join("\n");
    /** The commands are all in the job, in this order. */
    const inOrder = (job: Job, commands: string[]) => {
        const at = commands.map((command) => runOf(job).indexOf(command));
        expect(at).not.toContain(-1);
        expect(at).toEqual([...at].sort((a, b) => a - b));
    };

    describe("claude-release.yml, making the release commit", () => {
        const {build, ...others} = Object.fromEntries(workflows)["claude-release.yml"].jobs;

        it("builds the add-on with the new version, and commits it with the version and the changelog", () => {
            inOrder(build, ["npm version", "npm ci --ignore-scripts", "npm run build", "uses actions/upload-artifact@"]);
            inOrder(others.pr, [
                "uses actions/download-artifact@",
                "npm version",
                "release-plan.mjs changelog",
                "git add -A control4_studio",
                "git commit",
                "gh pr create",
            ]);
            expect(others.pr.needs).toEqual(["plan", "changelog", "build"]);
        });

        it("runs packages' code only in a job that can write nothing and is handed no token or secret", () => {
            expect(build.permissions).toEqual({contents: "read"});
            expect(JSON.stringify(build)).not.toMatch(/GH_TOKEN|github\.token|secrets\./);
            for (const job of Object.values(others)) expect(runOf(job)).not.toMatch(/\bnpm (ci|install|run)\b(?! sync-contract)/);
        });
    });

    describe("contract-follow.yml, syncing a changed contract", () => {
        const {follow, build, sync} = Object.fromEntries(workflows)["contract-follow.yml"].jobs;

        it("rebuilds the add-on, which has the contract in it, and commits both", () => {
            inOrder(build, ["node tools/sync-contract.mjs", "npm ci --ignore-scripts", "npm run build", "uses actions/upload-artifact@"]);
            inOrder(sync, [
                "uses actions/download-artifact@",
                "node tools/sync-contract.mjs",
                "git add contract control4_studio/app",
                "git commit",
                "gh pr create",
            ]);
            expect(sync.needs).toEqual(["follow", "build"]);
        });

        it("runs npm only in a job that can write nothing and is handed no token", () => {
            expect(build.permissions).toEqual({contents: "read"});
            expect(JSON.stringify(build)).not.toMatch(/GH_TOKEN|github\.token|secrets\./);
            for (const job of [follow, sync]) expect(runOf(job)).not.toMatch(/\bnpm (ci|install|run)\b(?! sync-contract)/);
        });
    });

    it("release.yml starts itself on a pushed tag, and its candidate review takes the run that makes", () => {
        const {jobs} = Object.fromEntries(workflows)["release.yml"];
        expect(jobs.start.if).toBe("github.event_name == 'push'");
        expect(jobs.start.steps?.[0].run).toContain("gh workflow run release.yml");
        const review = jobs["candidate-review"].steps?.find((s) => s.uses?.startsWith("anthropics/claude-code-action@"));
        expect(review?.with?.allowed_bots).toBe("github-actions");
    });
});
