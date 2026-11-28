// One device: its drawing (Day / Night), the selected button's set-up, and the device-wide settings. Read-only.
import {useEffect, useState} from "preact/hooks";
import {stringify} from "yaml";
import type {Action, ButtonConfig} from "../../src/model/device-config";
import {ledLook} from "../../src/model/led-preview";
import {PALETTE} from "../../src/model/profiles";
import {type CatalogueJson, catalogue, type DeviceDetail, loadDevice, meta, optionLabel} from "./api";
import {Drawing, type DrawnButton} from "./Drawing";
import {Icon} from "./kit/icons";
import {Card, Chip, Empty, KV, Seg} from "./kit/ui";

const MODE_WORD: Record<string, string> = {room_off: "Room off", room_master: "Room", scene: "Scene"};

/** An entity's friendly name, or its id when Home Assistant doesn't know it. */
const nameOf = (d: DeviceDetail, e: string) => d.entities[e]?.name ?? e;

function caption(d: DeviceDetail, b: ButtonConfig, label: string): string {
    if (d.profile.kind !== "keypad") return label;
    if (MODE_WORD[b.mode]) return MODE_WORD[b.mode];
    if (b.targets.length) return nameOf(d, b.targets[0]);
    return b.tap.kind === "none" ? "" : "Action";
}

function stepName(step: unknown): string {
    if (!step || typeof step !== "object") return String(step);
    const s = step as Record<string, unknown>;
    return String(s.alias ?? s.action ?? s.service ?? (s.event ? `event ${s.event}` : (Object.keys(s)[0] ?? "step")));
}

function ActionView({d, action}: {d: DeviceDetail; action: Action}) {
    if (action.kind === "none") return <span class="muted">—</span>;
    if (action.kind === "scene")
        return (
            <span>
                Scene:{" "}
                {action.lights
                    .map(
                        (l) =>
                            `${nameOf(d, l.entity)} ${l.state === "off" ? "off" : l.brightness_pct !== undefined ? `${l.brightness_pct} %` : l.brightness !== undefined ? `${Math.round(l.brightness / 2.55)} %` : "on"}`,
                    )
                    .join(", ")}
            </span>
        );
    const steps = Array.isArray(action.value) ? action.value : [action.value];
    return (
        <details class="yaml">
            <summary>
                {steps.length === 1 ? stepName(steps[0]) : `${steps.length} steps: ${steps.map(stepName).join(", ")}`}
                <Chip tone="muted">YAML</Chip>
            </summary>
            <pre>{stringify(action.value).trimEnd()}</pre>
        </details>
    );
}

function Swatch({name, brightness}: {name: string; brightness?: number}) {
    return (
        <span class="swatch" title={brightness !== undefined ? `${name}, ${brightness} %` : name}>
            <span class="dot" style={{background: PALETTE[name] ?? "transparent"}} />
            {name}
        </span>
    );
}

function Names({d, list, empty}: {d: DeviceDetail; list: string[]; empty: string}) {
    if (!list.length) return <span class="muted">{empty}</span>;
    return (
        <span class="names">
            {list.map((e) => (
                <span class="name" title={e}>
                    {nameOf(d, e)}
                    {d.entities[e] && <small class={`state s-${d.entities[e].state}`}>{d.entities[e].state}</small>}
                </span>
            ))}
        </span>
    );
}

function ButtonPanel({d, n, cat}: {d: DeviceDetail; n: number; cat: CatalogueJson}) {
    const b = d.config.buttons[n - 1];
    const view = d.buttons[n - 1];
    const input = (f: string) => cat.inputs[`b${n}_${f}`];
    const leds = d.profile.leds;
    const rows: [string, preact.ComponentChildren][] = [
        ["Tap does", optionLabel(input("mode"), b.mode)],
        ["Targets", <Names d={d} list={b.targets} empty="None" />],
        ["Tap action", <ActionView d={d} action={b.tap} />],
        ["Double tap", <ActionView d={d} action={b.double} />],
        ["Triple tap", <ActionView d={d} action={b.triple} />],
        ["Quadruple tap", <ActionView d={d} action={b.quad} />],
        ["Hold to dim", b.hold ? "Yes" : "No"],
    ];
    if (leds) {
        const shows =
            b.watch.length > 0 ? (
                <Names d={d} list={b.watch} empty="" />
            ) : b.mode === "room_off" || b.mode === "room_master" ? (
                "Every button's targets and the Room extras"
            ) : b.mode === "scene" ? (
                "Whether the Scene is Active"
            ) : (
                <Names d={d} list={b.targets} empty="Nothing (no targets)" />
            );
        rows.push(["LED shows", shows]);
        if (b.led.length) rows.push(["LED colour selects", <Names d={d} list={b.led} empty="" />]);
        rows.push([
            "Day colours",
            <span class="swatches">
                On <Swatch name={b.on} /> Off <Swatch name={b.off} />
            </span>,
        ]);
        rows.push([
            "Night colours",
            <span class="swatches">
                On <Swatch name={b.nightOn} /> Off <Swatch name={b.nightOff} />
            </span>,
        ]);
    }
    return (
        <Card title={`${view.label}`}>
            {view.problems.length > 0 && (
                <div class="chips problems">
                    {view.problems.map((p) => (
                        <Chip tone="bad" icon="alert">
                            {p}
                        </Chip>
                    ))}
                </div>
            )}
            <KV rows={rows} />
        </Card>
    );
}

function formatSetting(d: DeviceDetail, cat: CatalogueJson, key: string, value: unknown): preact.ComponentChildren {
    const input = cat.inputs[key];
    if (input.selectorKind === "select") return optionLabel(input, value);
    if (input.selectorKind === "boolean") return value ? "Yes" : "No";
    if (input.selectorKind === "entity") return <Names d={d} list={Array.isArray(value) ? (value as string[]) : value ? [String(value)] : []} empty="None" />;
    if (input.selectorKind === "number") {
        const unit = (input.selector as {unit_of_measurement?: string}).unit_of_measurement;
        return `${value}${unit ? ` ${unit}` : ""}`;
    }
    return value === undefined || value === null || value === "" ? "—" : String(value);
}

function Settings({d, cat}: {d: DeviceDetail; cat: CatalogueJson}) {
    const sections = cat.sections.filter((s) => s.key && s.key !== "device_section" && !/^b\d_section$/.test(s.key));
    return (
        <div class="masonry settings">
            {sections.map((s) => (
                <Card title={s.name}>
                    <KV
                        rows={s.inputs.map((k) => {
                            const v = d.config.settings[k];
                            const isDefault = JSON.stringify(v) === JSON.stringify(cat.inputs[k].default);
                            return [
                                cat.inputs[k].name,
                                <span title={cat.inputs[k].description} class={isDefault ? "muted" : ""}>
                                    {formatSetting(d, cat, k, v)}
                                </span>,
                            ];
                        })}
                    />
                </Card>
            ))}
        </div>
    );
}

export function DevicePage({id}: {id: string}) {
    const [d, setD] = useState<DeviceDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [selected, setSelected] = useState(1);
    const [nightChoice, setNight] = useState(false);
    useEffect(() => {
        setD(null);
        setError(null);
        setSelected(1);
        loadDevice(id).then(setD, (e: Error) => setError(e.message));
    }, [id]);
    const cat = catalogue.value;
    if (error) return <Empty>{error}</Empty>;
    if (!d || !cat) return <Empty>Loading…</Empty>;
    // A model with no LEDs has no Day / Night switch, so it never draws a night carried over from another device.
    const night = nightChoice && d.profile.leds;
    const states = Object.fromEntries(Object.entries(d.entities).map(([e, s]) => [e, {state: s.state, attributes: s.attributes}]));
    const drawn: DrawnButton[] = d.buttons.map((v) => {
        const b = d.config.buttons[v.number - 1];
        return {
            number: v.number,
            label: v.label,
            caption: caption(d, b, v.label),
            led: d.profile.leds ? ledLook(b, d.config, states, night) : null,
            problem: v.problems.length > 0,
        };
    });
    const nightOff = night && d.config.settings.night_enabled !== true;
    // A KC120277's engraving is backlit (keypad-wide): its night level while "Dim the backlight at night" is on.
    const s = d.config.settings;
    const backlight =
        d.model === "C4-KC120277"
            ? Number(night && s.night_enabled === true && s.night_backlight === true ? s.night_backlight_level : s.day_backlight_level)
            : null;
    return (
        <div class="page">
            <div class="page-head">
                <div>
                    <a class="back" href="#/devices">
                        <Icon name="back" size={16} /> Devices
                    </a>
                    <h1>{d.name}</h1>
                    <p class="lede">
                        {d.modelName} · {d.model}
                        {d.area ? ` · ${d.area}` : ""}
                    </p>
                </div>
                <div class="toolbar">
                    {d.automation && meta.value?.mode === "live" && (
                        <a class="btn" href={`/config/automation/edit/${encodeURIComponent(d.automation.id)}`} target="_top">
                            <Icon name="external" size={16} /> Open in Home Assistant
                        </a>
                    )}
                </div>
            </div>
            <div class="chips head-chips">
                {d.automation ? (
                    <Chip tone={d.automation.enabled ? "ok" : "warn"}>
                        {d.automation.alias}
                        {d.automation.enabled ? "" : " (turned off)"}
                    </Chip>
                ) : (
                    <Chip tone="muted">No c4_device automation yet: these are the blueprint's defaults</Chip>
                )}
                {d.problems.map((p) => (
                    <Chip tone="bad" icon="alert">
                        {p}
                    </Chip>
                ))}
            </div>
            <div class="device-grid">
                <div class="card drawing-card">
                    <div class="card-head">
                        <h2>On the wall</h2>
                        {d.profile.leds && (
                            <Seg
                                label="Time of day"
                                value={night ? "night" : "day"}
                                onChange={(v) => setNight(v === "night")}
                                options={[
                                    {v: "day", label: "Day"},
                                    {v: "night", label: "Night"},
                                ]}
                            />
                        )}
                    </div>
                    <Drawing model={d.model} buttons={drawn} selected={selected} onSelect={setSelected} night={night} backlight={backlight} />
                    <p class="small muted">
                        {d.profile.leds
                            ? nightOff
                                ? "Night is off in this automation, so the LEDs keep their day colours."
                                : "LEDs as the current states would light them. A preview: LED follow and Night Dim are not shown."
                            : "c4_device drives no LEDs on this model."}
                        {d.model === "C4-KC120277" && " Keycaps: the buttons this automation uses; the real layout comes from Zigbee2MQTT in a later version."}
                    </p>
                </div>
                <ButtonPanel d={d} n={selected} cat={cat} />
            </div>
            <h2 class="section-title">Device settings</h2>
            <Settings d={d} cat={cat} />
        </div>
    );
}
