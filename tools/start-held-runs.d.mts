export interface WorkflowRun {
    id: number;
    name: string;
    event: string;
    head_branch: string;
    conclusion: string | null;
    head_repository?: {full_name: string} | null;
}
export interface HeldRunsGitHub {
    runs(commit: string): Promise<WorkflowRun[]>;
    approve(id: number): Promise<unknown>;
    dispatchCi(branch: string): Promise<unknown>;
}
export function ownRuns(runs: WorkflowRun[], of: {repo: string; branch: string}): WorkflowRun[];
export function startHeldRuns(options: {
    repo: string;
    branch: string;
    commit: string;
    github: HeldRunsGitHub;
    wait: () => Promise<unknown>;
    tries?: number;
}): Promise<string[]>;
