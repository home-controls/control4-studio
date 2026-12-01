// The Zigbee2MQTT page: every Zigbee2MQTT instance and the control4-z2m release it runs, the releases on offer (release
// candidates marked), and updates: all instances that run control4-z2m at once, or one at a time, and a first install
// on one that has external JS on but no control4-z2m. Each push is proven by the instance's own status, and undone
// when it can't be (the server's z2m-deploy.ts); the run shows as it goes.
import {useEffect, useState} from "preact/hooks";
import {compareVersions, type ReleaseInfo} from "../../src/model/z2m-status";
import {type InstanceView, type JobView, loadZ2m, meta, startZ2mUpdate, z2m, z2mError} from "./api";
import {ask} from "./kit/dialog";
import {toast} from "./kit/toast";
import {Card, Chip, Empty} from "./kit/ui";

const RELEASES = "https://github.com/home-controls/control4-z2m/releases";

/**
 * Asks before a control4-z2m release is put on instances, saying what Studio will do and how it knows it worked. True to
 * go ahead. Getting started asks the same before its own Install and Update.
 */
export async function confirmZ2mUpdate(release: Pick<ReleaseInfo, "tag" | "version" | "candidate">, bases: string[], install: boolean): Promise<boolean> {
    const names = bases.join(", ");
    const ok = await ask({
        title: install
            ? `Install control4-z2m ${release.tag} on ${names}?`
            : `Put control4-z2m ${release.tag} on ${bases.length === 1 ? names : `${bases.length} instances`}?`,
        body: (
            <>
                <p>
                    Studio downloads the release from GitHub, checks it against its SHA256SUMS, and saves the converter, then the extension, on{" "}
                    {bases.length === 1 ? "the instance" : "each instance in turn"} ({names}). Zigbee2MQTT loads them at once: it doesn't restart, and neither
                    does the coordinator.
                </p>
                <p>
                    It counts only when the instance's own status reports the new build with no new problem. If it doesn't, Studio puts back what was there
                    before{install ? " (on a first install, removes the files again)" : ""} and stops.
                </p>
                {release.candidate && (
                    <p class="warn-text">
                        {release.tag} is a release candidate: it is for testing, before {release.version.replace(/-rc.*$/, "")} is released.
                    </p>
                )}
            </>
        ),
        confirm: install ? "Install" : "Update",
        danger: release.candidate,
    });
    return ok !== null;
}

export function Zigbee2mqttPage() {
    useEffect(() => {
        loadZ2m();
    }, []);
    const o = z2m.value;
    const [chosen, setChosen] = useState<string | undefined>(undefined);
    const running = !!o?.job && !o.job.finishedAt;
    if (z2mError.value) return <Page>{<div class="banner bad">Can't read the Zigbee2MQTT instances: {z2mError.value}</div>}</Page>;
    if (!o) return <Page>{<p class="muted">Reading the Zigbee2MQTT instances…</p>}</Page>;
    const tag = chosen ?? o.latest?.tag ?? o.releases[0]?.tag;
    const release = o.releases.find((r) => r.tag === tag);
    const runs = (i: InstanceView) => i.version !== undefined;
    const canInstall = (i: InstanceView) => !runs(i) && i.externalJs !== false;
    const behindChosen = (i: InstanceView) => runs(i) && !!release && i.version !== release.version;
    const toUpdate = o.instances.filter(behindChosen);

    async function go(bases: string[], install: boolean) {
        if (!release || !(await confirmZ2mUpdate(release, bases, install))) return;
        const err = await startZ2mUpdate(release.tag, bases);
        if (err) toast(err, "error");
    }

    return (
        <Page>
            {o.latest && o.behind > 0 && (
                <div class="note warn">
                    control4-z2m {o.latest.tag} is out: {o.behind} instance{o.behind === 1 ? " runs" : "s run"} an older release.
                </div>
            )}
            {o.mqttError && <div class="note warn">Studio can't use MQTT through Home Assistant: {o.mqttError}</div>}
            {o.releasesError && <div class="note warn">Can't list control4-z2m's releases: {o.releasesError}</div>}
            {o.job && <JobCard job={o.job} />}
            <Card
                title="Instances"
                actions={
                    <div class="toolbar">
                        <label class="small muted" for="z2m-release">
                            Release
                        </label>
                        <select
                            id="z2m-release"
                            class="select small"
                            value={tag}
                            disabled={running || !o.releases.length}
                            onChange={(e) => setChosen((e.target as HTMLSelectElement).value)}
                        >
                            {o.releases.map((r) => (
                                <option value={r.tag} key={r.tag}>
                                    {r.tag}
                                    {r.candidate ? " (release candidate)" : r.tag === o.latest?.tag ? " (newest)" : ""}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            class="btn primary small"
                            disabled={running || !toUpdate.length}
                            title={toUpdate.length ? undefined : "Every instance that runs control4-z2m is on this release"}
                            onClick={() =>
                                go(
                                    toUpdate.map((i) => i.base),
                                    false,
                                )
                            }
                        >
                            {toUpdate.length > 1 ? `Update ${toUpdate.length} instances` : "Update"}
                        </button>
                    </div>
                }
                class="wide"
            >
                {!o.instances.length ? (
                    <Empty>No Zigbee2MQTT instance has published its bridge info. Is Home Assistant's MQTT integration on the same broker?</Empty>
                ) : (
                    <div class="table-wrap">
                        <table class="data">
                            <thead>
                                <tr>
                                    <th>Instance</th>
                                    <th>Zigbee2MQTT</th>
                                    <th>control4-z2m</th>
                                    <th>Problems</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {o.instances.map((i) => (
                                    <tr key={i.base}>
                                        <td class="mono">{i.base}</td>
                                        <td>{i.z2mVersion ?? <span class="muted">?</span>}</td>
                                        <td>
                                            <VersionChip i={i} latest={o.latest?.version} />
                                        </td>
                                        <td>
                                            {i.problems.length ? (
                                                <span class="chips">
                                                    {i.problems.map((p) => (
                                                        <Chip key={p} tone="bad">
                                                            {p}
                                                        </Chip>
                                                    ))}
                                                </span>
                                            ) : runs(i) ? (
                                                <span class="muted">none</span>
                                            ) : null}
                                        </td>
                                        <td class="num">
                                            {behindChosen(i) && (
                                                <button type="button" class="btn small" disabled={running} onClick={() => go([i.base], false)}>
                                                    Update
                                                </button>
                                            )}
                                            {canInstall(i) && (
                                                <button type="button" class="btn small" disabled={running || !release} onClick={() => go([i.base], true)}>
                                                    Install {release?.tag}
                                                </button>
                                            )}
                                            {!runs(i) && i.externalJs === false && (
                                                <span class="muted small" title="advanced.enable_external_js in its Zigbee2MQTT settings">
                                                    External JS is off
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </Page>
    );
}

function Page({children}: {children: preact.ComponentChildren}) {
    return (
        <div class="page">
            <div class="page-head">
                <div>
                    <h1>Zigbee2MQTT</h1>
                    <p class="lede">
                        The control4-z2m extension and converter on each Zigbee2MQTT instance, and{" "}
                        <a href={RELEASES} target="_blank" rel="noreferrer">
                            its releases
                        </a>
                        . Studio puts a release on an instance without restarting Zigbee2MQTT{meta.value?.mode === "demo" ? " (here: made-up instances)" : ""}.
                    </p>
                </div>
            </div>
            {children}
        </div>
    );
}

function VersionChip({i, latest}: {i: InstanceView; latest?: string}) {
    if (i.version === undefined) return <span class="muted">not installed</span>;
    const title = i.build ? `build ${i.build}` : undefined;
    if (i.version === "dev")
        return (
            <Chip tone="info" title={title}>
                built from source
            </Chip>
        );
    const older = latest !== undefined && compareVersions(i.version, latest) < 0;
    return (
        <Chip tone={older ? "warn" : "ok"} title={title}>
            {i.version}
            {older ? ": older" : ""}
        </Chip>
    );
}

const STEP: Record<string, {tone: "ok" | "warn" | "bad" | "info" | "muted"; label: string}> = {
    waiting: {tone: "muted", label: "waiting"},
    working: {tone: "info", label: "working"},
    done: {tone: "ok", label: "done"},
    failed: {tone: "bad", label: "failed"},
    skipped: {tone: "muted", label: "skipped"},
};

function JobCard({job}: {job: JobView}) {
    const done = !!job.finishedAt;
    const failed = !!job.error || job.steps.some((s) => s.state === "failed");
    return (
        <Card
            title={done ? `Last update: control4-z2m ${job.tag}` : `Updating to control4-z2m ${job.tag}`}
            actions={done ? <Chip tone={failed ? "bad" : "ok"}>{failed ? "stopped" : "finished"}</Chip> : <Chip tone="info">running</Chip>}
            class="wide"
        >
            {job.phase && <p class="muted">{job.phase}…</p>}
            {job.error && <div class="note warn">{job.error}</div>}
            <table class="data">
                <tbody>
                    {job.steps.map((s) => (
                        <tr key={s.base}>
                            <td class="mono">{s.base}</td>
                            <td>{s.install ? "install" : "update"}</td>
                            <td>
                                <Chip tone={STEP[s.state].tone}>{STEP[s.state].label}</Chip>
                            </td>
                            <td>{s.result ?? ""}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Card>
    );
}
