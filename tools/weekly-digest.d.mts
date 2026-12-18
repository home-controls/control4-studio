export const DIGEST_LABEL: string;
export interface DigestItem {
    number: number;
    title: string;
    labels: string[];
    isPr: boolean;
    closed?: boolean;
    stateReason?: string;
    base?: string;
}
export interface DigestList {
    items: DigestItem[];
    total: number;
    search: string;
}
export interface DigestRelease {
    tag: string;
    name: string;
    url: string;
    prerelease: boolean;
    published: string;
}
export interface DigestWaiting {
    name: string;
    ref: string;
    url: string;
    since: string;
}
export interface Digest {
    repo: string;
    defaultBranch: string;
    since: Date;
    until: Date;
    merged: DigestList;
    releases: DigestRelease[];
    waiting: DigestWaiting[];
    opened: DigestList;
    closed: DigestList;
    needsMaintainer: DigestList;
    needsInfo: DigestList;
}
export function weekTitle(since: Date): string;
export function plain(text: string | undefined): string;
export function formatDigest(d: Digest): {title: string; body: string};
export function gather(repo: string, until?: Date, days?: number): Promise<Digest>;
