// Every Control4 device c4_device takes, and every remote c4_remote takes, by area: each as a card with a small drawing
// of it (a wall device in its finish with its LEDs as they are now, a remote with its screen), what it controls or
// shows, whether it is set up, and what is wrong. Filters narrow the list to what is on now, what isn't set up, or
// what needs attention; a device that is offline or low on battery says so in a word, in place of "Needs attention".
// Hovering or focusing a card reads its page ahead, so opening it is instant. At the top, Getting started, while a step
// is left (GettingStarted.tsx). At the foot, the blueprints' earlier copies, when Studio has kept any
// (blueprint-copies.tsx), and Export and import (export-import.tsx).
import {useState} from "preact/hooks";
import {healthWord} from "../../src/model/device-health";
import {remoteProfileOf} from "../../src/model/profiles";
import {
    type DeviceSummary,
    devices,
    lastKey,
    lastPress,
    type Preview,
    prefetchDevice,
    prefetchRemote,
    previews,
    type RemoteSummary,
    remoteCatalogue,
    remotePreviews,
    remotes,
    type UnsupportedDevice,
    unsupported,
} from "./api";
import {EarlierCopies} from "./blueprint-copies";
import {Drawing} from "./Drawing";
import {LoadPill, loadTitle} from "./device-parts";
import {ExportImport} from "./export-import";
import {GettingStarted} from "./GettingStarted";
import {Empty, Search, Seg, Stat} from "./kit/ui";
import {RemoteDrawing} from "./RemoteDrawing";

type Filter = "all" | "on" | "unset" | "problems" | "elsewhere";

/** A remote's card: its screen as c4_remote has it now, and whether it is set up. */
function RemoteCard({r}: {r: RemoteSummary}) {
    const profile = remoteProfileOf(r.model);
    const screen = remotePreviews.value[r.id]?.screen;
    const key = lastKey.value?.device === r.id ? lastKey.value : null;
    const renamed = remoteCatalogue.value?.renamed ?? {};
    const status = !r.automation ? "unset" : r.automation.enabled ? "ok" : "off";
    return (
        <a
            class={`card device-card remote-card${r.problems.length ? " has-problem" : ""}`}
            href={`#/remote/${r.id}`}
            onMouseEnter={() => prefetchRemote(r.id)}
            onFocus={() => prefetchRemote(r.id)}
            onTouchStart={() => prefetchRemote(r.id)}
        >
            <span class="device-pic">
                {profile && screen ? (
                    <RemoteDrawing profile={profile} screen={screen} flash={key ? {key: renamed[key.button] ?? key.button, at: key.at} : null} mini />
                ) : (
                    <span class="pic-blank" />
                )}
            </span>
            <span class="device-meta">
                <b class="device-name">{r.name}</b>
                <small class="t-small">{r.modelName}</small>
                <span class="device-load t-small" title={screen ? [screen.line1, screen.line2].filter(Boolean).join(" · ") : undefined}>
                    {screen?.line2 ? (
                        <span class="load-name">{screen.line2}</span>
                    ) : (
                        <span class="load-none">{r.automation ? "Nothing playing" : "Not on c4_remote"}</span>
                    )}
                </span>
                <span class="status t-small" title={r.problems.join(" ") || undefined}>
                    <span class={`dot ${r.problems.length ? "bad" : status === "ok" ? "ok" : status === "off" ? "warn" : ""}`} />
                    {r.problems.length
                        ? (healthWord(r.health) ?? "Needs attention")
                        : status === "ok"
                          ? "Set up"
                          : status === "off"
                            ? "Turned off"
                            : "Not set up"}
                </span>
            </span>
        </a>
    );
}

/** A card in the list: a wall device or a remote. */
type Item = {kind: "device"; d: DeviceSummary} | {kind: "remote"; r: RemoteSummary};
const areaOf = (i: Item) => (i.kind === "device" ? i.d.area : i.r.area) ?? "No area";

function DeviceCard({d}: {d: DeviceSummary}) {
    const p = previews.value[d.id];
    const press = lastPress.value?.device === d.id ? lastPress.value : null;
    const status = !d.automation ? "unset" : d.automation.enabled ? "ok" : "off";
    return (
        <a
            class={`card device-card${d.problems.length ? " has-problem" : ""}${p?.load?.on ? " is-on" : ""}`}
            href={`#/device/${d.id}`}
            onMouseEnter={() => prefetchDevice(d.id)}
            onFocus={() => prefetchDevice(d.id)}
            onTouchStart={() => prefetchDevice(d.id)}
        >
            <span class="device-pic" title={p?.alert ? `LED alert: ${p.alert}` : undefined}>
                {p ? (
                    <Drawing
                        model={d.model}
                        buttons={p.buttons}
                        night={false}
                        backlight={p.backlight}
                        caps={p.caps}
                        finish={p.finish}
                        flash={press ? {button: press.button, at: press.at} : null}
                        mini
                    />
                ) : (
                    <span class="pic-blank" />
                )}
            </span>
            <span class="device-meta">
                <b class="device-name">{d.name}</b>
                <small class="t-small">{d.modelName}</small>
                {/* every card has both rows, so cards side by side are as tall as each other */}
                <span class="device-load t-small" title={p?.load ? loadTitle(p.load) : undefined}>
                    {p?.load ? (
                        <>
                            <LoadPill load={p.load} />
                            {p.load.name && <span class="load-name">{p.load.name}</span>}
                        </>
                    ) : (
                        <span class="load-none">Controls nothing yet</span>
                    )}
                </span>
                <span class="status t-small" title={d.problems.join(" ") || undefined}>
                    <span class={`dot ${d.problems.length ? "bad" : status === "ok" ? "ok" : status === "off" ? "warn" : ""}`} />
                    {d.problems.length
                        ? (healthWord(d.health) ?? "Needs attention")
                        : status === "ok"
                          ? "Set up"
                          : status === "off"
                            ? "Turned off"
                            : "Not set up"}
                </span>
            </span>
        </a>
    );
}

/**
 * A Control4 device Studio can't set up: a model its blueprints don't take, or one control4-z2m can't name yet (a device
 * that has just joined, before its check-in). Not a link: there is no page to open, only why and what to do, and for one
 * in Zigbee2MQTT, Test this device (DeviceTest.tsx), whose report helps get it added.
 */
function UnsupportedCard({u}: {u: UnsupportedDevice}) {
    return (
        <div class="card device-card unsupported-card">
            <span class="device-pic">
                <span class="pic-blank pic-model t-small">{u.reportedModel ?? u.model}</span>
            </span>
            <span class="device-meta">
                <b class="device-name">{u.name}</b>
                <small class="t-small">{u.reportedModel ? `${u.model} (checked in as ${u.reportedModel})` : u.model}</small>
                <small class="t-small unsupported-why">{u.why}</small>
                <span class="status t-small">
                    <span class="dot warn" />
                    Can't be set up yet
                </span>
                {u.testable && (
                    <a class="btn small test-device" href={`#/test/${u.id}`} title="Test it and report how it behaves, so it can be added">
                        Test this device
                    </a>
                )}
            </span>
        </div>
    );
}

/** Whether a card passes the filter: a remote is never "on now" (it drives nothing of its own). */
const matches = (f: Filter, i: Item, p: Preview | undefined) => {
    const s = i.kind === "device" ? i.d : i.r;
    return (
        f === "all" ||
        (f === "on" && i.kind === "device" && !!p?.load?.on) ||
        (f === "unset" && !s.automation) ||
        (f === "problems" && s.problems.length > 0) ||
        (f === "elsewhere" && i.kind === "device" && !!p?.elsewhere)
    );
};

export function DeviceList() {
    const [q, setQ] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const wall = devices.value;
    if (!wall) return null;
    const pv = previews.value;
    const all: Item[] = [...wall.map((d): Item => ({kind: "device", d})), ...remotes.value.map((r): Item => ({kind: "remote", r}))];
    const text = (i: Item) =>
        i.kind === "device"
            ? `${i.d.name} ${i.d.area ?? ""} ${i.d.model} ${i.d.modelName}`
            : `${i.r.name} ${i.r.area ?? ""} ${i.r.model} ${i.r.modelName} remote`;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all
        .filter((i) => matches(filter, i, i.kind === "device" ? pv[i.d.id] : undefined))
        .filter((i) => words.every((w) => text(i).toLowerCase().includes(w)));
    const areas = [...new Set(shown.map(areaOf))].sort((a, b) => (a === "No area" ? 1 : b === "No area" ? -1 : a.localeCompare(b)));
    const summaries = all.map((i) => (i.kind === "device" ? i.d : i.r));
    const problems = summaries.filter((s) => s.problems.length).length;
    // the devices Studio can't set up count as devices that aren't set up, and show under the list with "All" or "Not set up"
    const cantSetUp = unsupported.value;
    const cantShown =
        filter === "all" || filter === "unset"
            ? cantSetUp.filter((u) => words.every((w) => `${u.name} ${u.area ?? ""} ${u.model} ${u.reportedModel ?? ""}`.toLowerCase().includes(w)))
            : [];
    const unset = summaries.filter((s) => !s.automation).length + cantSetUp.length;
    const total = all.length + cantSetUp.length;
    const on = wall.filter((d) => pv[d.id]?.load?.on).length;
    const elsewhere = wall.filter((d) => pv[d.id]?.elsewhere).length;
    const why =
        filter === "on"
            ? "is on right now"
            : filter === "unset"
              ? "is waiting to be set up"
              : filter === "problems"
                ? "needs attention"
                : filter === "elsewhere"
                  ? "is set up in part by other automations"
                  : "";
    return (
        <div class="page">
            <div class="page-head">
                <div>
                    <h1>Devices</h1>
                    <p class="lede">
                        Every Control4 wall device and remote in the house, live: LEDs, screens and what they control, as they are right now. Pick one to set it
                        up.
                    </p>
                </div>
                <div class="toolbar">
                    <Search value={q} onInput={setQ} placeholder="Search devices, remotes or rooms" />
                </div>
            </div>
            <GettingStarted onShow={setFilter} />
            <div class="stats">
                <Stat label="Devices" value={total} />
                <Stat label="On now" value={on} tone={on ? "ok" : undefined} />
                <Stat label="Not set up" value={unset} />
                <Stat label="Need attention" value={problems} tone={problems ? "bad" : undefined} />
            </div>
            <div class="list-filters">
                <Seg
                    label="Show"
                    value={filter}
                    onChange={setFilter}
                    options={[
                        {v: "all", label: `All ${total}`},
                        {v: "on", label: `On now ${on}`},
                        {v: "unset", label: `Not set up ${unset}`},
                        {v: "problems", label: `Need attention ${problems}`},
                        // devices other automations still set up in part: open one to move it into Studio
                        ...(elsewhere || filter === "elsewhere" ? [{v: "elsewhere" as const, label: `Set up elsewhere ${elsewhere}`}] : []),
                    ]}
                />
            </div>
            {shown.length + cantShown.length === 0 && (
                <Empty>
                    {q
                        ? `No device matches “${q}”${why ? ` and ${why}` : ""}.`
                        : total === 0
                          ? "No Control4 device in Home Assistant yet."
                          : `Nothing ${why || "here"}.`}
                </Empty>
            )}
            <div class="areas">
                {areas.map((area) => (
                    <section class="area" key={area}>
                        <h2 class="area-name t-label">{area}</h2>
                        <div class="device-grid-list">
                            {shown
                                .filter((i) => areaOf(i) === area)
                                .map((i) => (i.kind === "device" ? <DeviceCard key={i.d.id} d={i.d} /> : <RemoteCard key={i.r.id} r={i.r} />))}
                        </div>
                    </section>
                ))}
            </div>
            {cantShown.length > 0 && (
                <section class="area cant-set-up">
                    <h2 class="area-name t-label">Can't be set up here yet</h2>
                    <p class="t-small muted">Control4 devices in Home Assistant that Studio can't set up, and why. Nothing here is changed.</p>
                    <div class="device-grid-list">
                        {cantShown.map((u) => (
                            <UnsupportedCard key={u.id} u={u} />
                        ))}
                    </div>
                </section>
            )}
            <EarlierCopies />
            <ExportImport />
        </div>
    );
}
