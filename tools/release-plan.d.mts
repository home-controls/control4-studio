export const SHIPPED: string[];
export const SOAK_HOURS: number;
export interface Commit {
    sha: string;
    subject: string;
    shipped: boolean;
    labels?: string[];
}
export interface Tag {
    name: string;
    commit: string;
}
export interface PlanState {
    version: string;
    released?: {version: string; commit: string};
    commits: Commit[];
    tags: Tag[];
    openPr?: {number: number; branch: string; bot: boolean; current: boolean};
    candidate?: {deployment?: {state: string; at: string}; bugs: {number: number; open: boolean; fixed: boolean}[]};
    cut: boolean;
    now: Date;
}
export type Step =
    | {action: "none"; reason: string}
    | {action: "pr"; reason: string; version: string; branch: string; previous: string; prs: number[]; replace?: number}
    | {action: "tag"; reason: string; version: string; tag: string; commit: string};
export function compareVersions(a: string, b: string): number;
export function bump(version: string, minor: boolean): string;
export function isReleaseCommit(subject: string, version: string): boolean;
export function namesCandidate(text: string, version: string): boolean;
export function pullNumbers(commits: {subject: string}[]): number[];
export function candidatesOf(version: string, tags: Tag[], commits: Commit[]): {tag: string; n: number; commit: string; at: number}[];
export function decide(s: PlanState): Step;
export function withChangelogEntry(changelog: string, version: string, entry: string): string;
export function gather(options: {repo: string; main?: string; cut?: boolean; now?: Date}): Promise<PlanState>;
