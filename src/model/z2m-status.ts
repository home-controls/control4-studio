/** What the Zigbee2MQTT page shows (src/server/z2m-updater.ts), as the page reads it. */

/** One control4-z2m release on offer. */
export interface ReleaseInfo {
    tag: string;
    /** Its version, as an instance's status reports it (the tag without its "v"). */
    version: string;
    candidate: boolean;
    publishedAt: string;
    url: string;
}

/** One Zigbee2MQTT instance. */
export interface InstanceView {
    base: string;
    /** Zigbee2MQTT's own version. */
    z2mVersion?: string;
    /** Its advanced.enable_external_js; undefined when its bridge info doesn't say. */
    externalJs?: boolean;
    /** The control4-z2m release it runs, from its status ("dev" for a build from source); absent when it reports none. */
    version?: string;
    build?: string | null;
    problems: string[];
    /** When it last reported its status. */
    statusAt?: string;
}

/** One instance's part in an update run. */
export interface StepView {
    base: string;
    install: boolean;
    state: "waiting" | "working" | "done" | "failed" | "skipped";
    result?: string;
}

export interface JobView {
    tag: string;
    startedAt: string;
    finishedAt?: string;
    /** What the run is doing now, in words, while it runs. */
    phase?: string;
    steps: StepView[];
    /** Why the whole run stopped before touching an instance. */
    error?: string;
}

export interface Overview {
    /** Why Studio can't listen to MQTT through Home Assistant (it has no MQTT integration, say); absent when it can. */
    mqttError?: string;
    instances: InstanceView[];
    releases: ReleaseInfo[];
    releasesError?: string;
    /** The newest full release. */
    latest?: ReleaseInfo;
    /** How many instances running control4-z2m are on an older release than `latest`. */
    behind: number;
    job?: JobView;
}

/** Compares two versions (0.4.2 > 0.4.2-rc.1 > 0.4.1); a version that isn't x.y.z[-rc.N] sorts first. */
export function compareVersions(a: string, b: string): number {
    const p = (v: string) => {
        const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-rc\.?(\d+))?$/.exec(v);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? Number.POSITIVE_INFINITY : Number(m[4])] : undefined;
    };
    const x = p(a);
    const y = p(b);
    if (!x || !y) return x ? 1 : y ? -1 : 0;
    for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i];
    return 0;
}
