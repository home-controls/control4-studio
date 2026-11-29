// Every Control4 device c4_device takes, by area: each as a card with a small drawing of it, its LEDs as they are now,
// whether it is set up, and what is wrong. Hovering or focusing a card reads its page ahead, so opening it is instant.
import {useState} from "preact/hooks";
import {type DeviceSummary, devices, lastPress, prefetchDevice, previews} from "./api";
import {Drawing} from "./Drawing";
import {Empty, Search, Stat} from "./kit/ui";

function DeviceCard({d}: {d: DeviceSummary}) {
    const p = previews.value[d.id];
    const press = lastPress.value?.device === d.id ? lastPress.value : null;
    const status = !d.automation ? "unset" : d.automation.enabled ? "ok" : "off";
    return (
        <a
            class={`card device-card${d.problems.length ? " has-problem" : ""}`}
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
                <span class="status t-small" title={d.problems.join(" ") || undefined}>
                    <span class={`dot ${d.problems.length ? "bad" : status === "ok" ? "ok" : status === "off" ? "warn" : ""}`} />
                    {d.problems.length ? "Needs attention" : status === "ok" ? "Set up" : status === "off" ? "Turned off" : "Not set up"}
                </span>
            </span>
        </a>
    );
}

export function DeviceList() {
    const [q, setQ] = useState("");
    const all = devices.value;
    if (!all) return null;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((d) => words.every((w) => `${d.name} ${d.area ?? ""} ${d.model} ${d.modelName}`.toLowerCase().includes(w)));
    const areas = [...new Set(shown.map((d) => d.area ?? "No area"))];
    const problems = all.filter((d) => d.problems.length).length;
    return (
        <div class="page">
            <div class="page-head">
                <div>
                    <h1>Devices</h1>
                    <p class="lede">Every Control4 wall device in the house, as it looks right now. Pick one to set it up.</p>
                </div>
                <div class="toolbar">
                    <Search value={q} onInput={setQ} placeholder="Search devices" />
                </div>
            </div>
            <div class="stats">
                <Stat label="Devices" value={all.length} />
                <Stat label="Set up" value={all.filter((d) => d.automation).length} tone="ok" />
                <Stat label="Not set up" value={all.filter((d) => !d.automation).length} />
                <Stat label="Need attention" value={problems} tone={problems ? "bad" : undefined} />
            </div>
            {shown.length === 0 && <Empty>No device matches “{q}”.</Empty>}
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
