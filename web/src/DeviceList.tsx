// Every Control4 device c4_device takes, by area: each as a card with a small drawing of it in its finish, its LEDs as
// they are now, what it controls and whether that is on, whether it is set up, and what is wrong. Filters narrow the
// list to what is on now, what isn't set up, or what needs attention. Hovering or focusing a card reads its page
// ahead, so opening it is instant.
import {useState} from "preact/hooks";
import {type DeviceSummary, devices, lastPress, type Preview, prefetchDevice, previews} from "./api";
import {Drawing} from "./Drawing";
import {LoadPill} from "./device-parts";
import {Empty, Search, Seg, Stat} from "./kit/ui";

type Filter = "all" | "on" | "unset" | "problems";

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
            <span class="device-pic">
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
                <span class="device-load t-small" title={p?.load?.name ? `${p.load.name}: ${p.load.text}` : undefined}>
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
                    {d.problems.length ? "Needs attention" : status === "ok" ? "Set up" : status === "off" ? "Turned off" : "Not set up"}
                </span>
            </span>
        </a>
    );
}

const matches = (f: Filter, d: DeviceSummary, p: Preview | undefined) =>
    f === "all" || (f === "on" && !!p?.load?.on) || (f === "unset" && !d.automation) || (f === "problems" && d.problems.length > 0);

export function DeviceList() {
    const [q, setQ] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const all = devices.value;
    if (!all) return null;
    const pv = previews.value;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all
        .filter((d) => matches(filter, d, pv[d.id]))
        .filter((d) => words.every((w) => `${d.name} ${d.area ?? ""} ${d.model} ${d.modelName}`.toLowerCase().includes(w)));
    const areas = [...new Set(shown.map((d) => d.area ?? "No area"))];
    const problems = all.filter((d) => d.problems.length).length;
    const unset = all.filter((d) => !d.automation).length;
    const on = all.filter((d) => pv[d.id]?.load?.on).length;
    const why = filter === "on" ? "is on right now" : filter === "unset" ? "is waiting to be set up" : filter === "problems" ? "needs attention" : "";
    return (
        <div class="page">
            <div class="page-head">
                <div>
                    <h1>Devices</h1>
                    <p class="lede">
                        Every Control4 wall device in the house, live: its LEDs and what it controls, as they are right now. Pick one to set it up.
                    </p>
                </div>
                <div class="toolbar">
                    <Search value={q} onInput={setQ} placeholder="Search devices or rooms" />
                </div>
            </div>
            <div class="stats">
                <Stat label="Devices" value={all.length} />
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
                        {v: "all", label: `All ${all.length}`},
                        {v: "on", label: `On now ${on}`},
                        {v: "unset", label: `Not set up ${unset}`},
                        {v: "problems", label: `Need attention ${problems}`},
                    ]}
                />
            </div>
            {shown.length === 0 && <Empty>{q ? `No device matches “${q}”${why ? ` and ${why}` : ""}.` : `Nothing ${why || "here"}.`}</Empty>}
            <div class="areas">
                {areas.map((area) => (
                    <section class="area" key={area}>
                        <h2 class="area-name t-label">{area}</h2>
                        <div class="device-grid-list">
                            {shown
                                .filter((d) => (d.area ?? "No area") === area)
                                .map((d) => (
                                    <DeviceCard key={d.id} d={d} />
                                ))}
                        </div>
                    </section>
                ))}
            </div>
        </div>
    );
}
