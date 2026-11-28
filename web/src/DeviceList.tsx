// Every Control4 device c4_device takes, by area: its model, whether it has a c4_device automation, and what is wrong.
import {useState} from "preact/hooks";
import {type DeviceSummary, devices} from "./api";
import {Icon} from "./kit/icons";
import {go} from "./kit/route";
import {Chip, Empty, Search, Stat} from "./kit/ui";

const KIND_ICON: Record<string, string> = {"C4-4SF120": "fan", "LOZ-5S1-W": "outlet"};
const iconOf = (d: DeviceSummary) => KIND_ICON[d.model] ?? (/^C4-K[CP]/.test(d.model) ? "keypad" : "toggle");

function Row({d}: {d: DeviceSummary}) {
    return (
        <tr class="clickable" onClick={() => go("device", d.id)}>
            <td>
                <a class="cell-name" href={`#/device/${d.id}`} onClick={(e) => e.stopPropagation()}>
                    <Icon name={iconOf(d)} size={20} />
                    <span>
                        {d.name}
                        <small>
                            {d.modelName} · {d.model}
                        </small>
                    </span>
                </a>
            </td>
            <td>
                {d.automation ? (
                    d.automation.enabled ? (
                        <Chip tone="ok">Set up</Chip>
                    ) : (
                        <Chip tone="warn" title="The automation is turned off in Home Assistant">
                            Turned off
                        </Chip>
                    )
                ) : (
                    <Chip tone="muted">Not set up</Chip>
                )}
            </td>
            <td>
                {d.problems.map((p) => (
                    <Chip tone="bad" icon="alert" title={p}>
                        {p.split(":")[0]}
                    </Chip>
                ))}
            </td>
        </tr>
    );
}

export function DeviceList() {
    const [q, setQ] = useState("");
    const all = devices.value;
    if (!all) return null;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((d) => words.every((w) => `${d.name} ${d.area ?? ""} ${d.model} ${d.modelName}`.toLowerCase().includes(w)));
    const areas = [...new Set(shown.map((d) => d.area ?? "No area"))];
    return (
        <div class="page">
            <div class="page-head">
                <div>
                    <h1>Devices</h1>
                    <p class="lede">Every Control4 wall device the c4_device blueprint works with. Pick one to see its buttons and LEDs.</p>
                </div>
                <div class="toolbar">
                    <Search value={q} onInput={setQ} placeholder="Search devices" />
                </div>
            </div>
            <div class="stats">
                <Stat label="Devices" value={all.length} />
                <Stat label="Set up" value={all.filter((d) => d.automation).length} sub="have a c4_device automation" tone="ok" />
                <Stat label="Not set up" value={all.filter((d) => !d.automation).length} />
                <Stat label="Problems" value={all.filter((d) => d.problems.length).length} tone={all.some((d) => d.problems.length) ? "bad" : undefined} />
            </div>
            {shown.length === 0 && <Empty>No device matches.</Empty>}
            {areas.map((area) => (
                <section class="card table-wrap area">
                    <h2 class="area-name">{area}</h2>
                    <table class="devices">
                        <tbody>
                            {shown
                                .filter((d) => (d.area ?? "No area") === area)
                                .map((d) => (
                                    <Row key={d.id} d={d} />
                                ))}
                        </tbody>
                    </table>
                </section>
            ))}
        </div>
    );
}
