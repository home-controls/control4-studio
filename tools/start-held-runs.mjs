// Starts the checks of a pull request a workflow opened or updated with its own GITHUB_TOKEN.
//
//   node tools/start-held-runs.mjs <branch> <commit>      (GH_TOKEN with actions: write, GITHUB_REPOSITORY)
//
// GitHub makes such a pull request's runs but holds them ("action_required") until someone with write access starts
// them, and the pull request can't merge while they are held, however green CI is on the same commit. The release
// agent (claude-release.yml) and contract-follow.yml run this right after they push and open theirs. It starts only
// the runs of that branch of this repository, at the commit the workflow made: never a fork's. When GitHub makes no
// run at all, it starts CI on the branch with workflow_dispatch. A run it may not start fails it, so the workflow is
// red instead of the pull request waiting unseen.
import path from "node:path";
import {fileURLToPath} from "node:url";

const EVERY_MS = 5000;
/** How long GitHub gets to make the runs: they appear within about ten seconds. */
const TRIES = 18;

/** The pull request runs that are `branch`'s own in `repo`, not a fork's with a branch of the same name. */
export function ownRuns(runs, {repo, branch}) {
    return runs.filter((r) => r.event === "pull_request" && r.head_branch === branch && r.head_repository?.full_name === repo);
}

/**
 * Starts what is held at `commit`, and returns the names of the runs it started. `github` lists the commit's runs,
 * approves one and dispatches CI; `wait` passes the time between two looks.
 */
export async function startHeldRuns({repo, branch, commit, github, wait, tries = TRIES}) {
    const started = new Map();
    let settled = 0;
    for (let i = 0; i < tries; i++) {
        const runs = ownRuns(await github.runs(commit), {repo, branch});
        const held = runs.filter((r) => r.conclusion === "action_required" && !started.has(r.id));
        for (const run of held) {
            await github.approve(run.id);
            started.set(run.id, run.name);
        }
        // the runs don't all appear at once: done when a second look finds nothing more to start
        settled = runs.length && !held.length ? settled + 1 : 0;
        if (settled === 2) return [...started.values()];
        await wait();
    }
    if (!started.size) await github.dispatchCi(branch);
    return [...started.values()];
}

function githubOf(repo, token) {
    const call = async (method, route, body) => {
        const res = await fetch(`https://api.github.com/repos/${repo}/${route}`, {
            method,
            headers: {
                Accept: "application/vnd.github+json",
                Authorization: `Bearer ${token}`,
                "User-Agent": "control4-studio-start-held-runs",
                "X-GitHub-Api-Version": "2022-11-28",
            },
            body: body && JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`GitHub ${method} ${route}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
        return res;
    };
    return {
        runs: async (commit) => (await (await call("GET", `actions/runs?head_sha=${commit}&per_page=100`)).json()).workflow_runs,
        approve: (id) => call("POST", `actions/runs/${id}/approve`),
        dispatchCi: (ref) => call("POST", "actions/workflows/ci.yml/dispatches", {ref}),
    };
}

async function main([branch, commit]) {
    const {GH_TOKEN: token, GITHUB_REPOSITORY: repo} = process.env;
    if (!branch || !/^[0-9a-f]{40}$/.test(commit ?? "") || !token || !repo) {
        console.error("usage: node tools/start-held-runs.mjs <branch> <commit>   (with GH_TOKEN and GITHUB_REPOSITORY)");
        return 2;
    }
    const wait = () => new Promise((done) => setTimeout(done, EVERY_MS));
    try {
        const started = await startHeldRuns({repo, branch, commit, github: githubOf(repo, token), wait});
        console.log(started.length ? `Started on ${branch}: ${started.join(", ")}` : `Nothing was held on ${branch}`);
        return 0;
    } catch (error) {
        console.error(
            `::error::${branch}'s pull request can't merge until its checks are started: open it and press "Approve workflows to run". ${error.message}`,
        );
        return 1;
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
