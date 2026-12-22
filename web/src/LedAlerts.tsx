// A device's LED alerts: each c4_kp_led_notify automation that shows on it (when entities are in a state, an effect in a
// colour on chosen LEDs, until it clears or a number of times), with what it does in a sentence and the other devices
// a shared one shows on; adding, editing and removing them. Each is saved on its own, apart from the device's Save.
import {useEffect, useState} from "preact/hooks";
import {alertButtons, alertProblems, alertSummary, buttonsText, colourName, type LedAlert, newAlert} from "../../src/model/led-alert";
import {PALETTE, profileOf} from "../../src/model/profiles";
import {
    alertBlueprint,
    alertCatalogue,
    type CatalogueJson,
    type DeviceDetail,
    devices,
    installAlertBlueprint,
    type LoadedAlert,
    loadAlertBlueprint,
    meta,
    removeAlert,
    saveAlert,
} from "./api";
import {useEarlierCopies} from "./blueprint-copies";
import {EntityPicker, nameOf, SettingControl} from "./controls";
import {confirmIt} from "./kit/dialog";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {Chip, Seg, Toggle} from "./kit/ui";

/** An alert being edited: its automation id (none for a new one), name, inputs, and the hash it started from. */
interface Editing {
    id?: string;
    alias: string;
    alert: LedAlert;
    baseHash: string;
}

/** What a Night entity can be: on at night. */
const NIGHT_DOMAINS = ["input_boolean", "schedule", "binary_sensor", "switch"];

/** An alert colour's swatch: a palette name (`warm_white` is the palette's "Warm White"), else the hex it is. */
function swatch(color: string): string {
    if (color.startsWith("#")) return color;
    return PALETTE[color.replace(/_/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase())] ?? "transparent";
}

/** A labelled row of the alert editor. */
function Row({label, help, children}: {label: string; help?: string; children: preact.ComponentChildren}) {
    return (
        <div class="edit-row">
            <div class="edit-label t-small" title={help}>
                {label}
            </div>
            <div class="edit-value">{children}</div>
        </div>
    );
}

/** The alert's colour: the blueprint's palette as swatches. */
function AlertColour({value, options, onChange}: {value: string; options: string[]; onChange: (v: string) => void}) {
    return (
        <span class="alert-colours" role="listbox" aria-label="Colour">
            {options.map((c) => (
                <button
                    type="button"
                    role="option"
                    aria-selected={c === value}
                    title={colourName(c)}
                    class={`swatch-btn${c === value ? " current" : ""}`}
                    style={{background: swatch(c)}}
                    onClick={() => onChange(c)}
                />
            ))}
            {!options.includes(value) && <span class="t-small muted">{value}</span>}
        </span>
    );
}

/** Which of the device's LEDs: every one, or Buttons picked by name. */
function LedPicks({value, labels, model, onChange}: {value: string; labels: string[]; model: string; onChange: (v: string) => void}) {
    const picked = alertButtons(value, model);
    const all = picked === "all";
    const set = new Set(Array.isArray(picked) ? picked : []);
    const flip = (n: number) => {
        const next = new Set(set);
        if (next.has(n)) next.delete(n);
        else next.add(n);
        onChange(next.size ? buttonsText([...next]) : "");
    };
    return (
        <div class="led-picks">
            <span class="led-all t-small">
                <Toggle on={all} onChange={(on) => onChange(on ? "all" : "")} label="Every LED" /> Every LED
            </span>
            {!all &&
                labels.map((label, i) => (
                    <button type="button" class={`chip-btn t-small${set.has(i + 1) ? " on" : ""}`} aria-pressed={set.has(i + 1)} onClick={() => flip(i + 1)}>
                        {label}
                    </button>
                ))}
            {picked === null && value && <span class="t-small muted">Set as LEDs “{value}” (by slot): pick Buttons to change it.</span>}
        </div>
    );
}

/** The other devices with LEDs it shows on: chips, and a list to add one. */
function AlsoOn({value, me, onChange}: {value: string[]; me: string; onChange: (v: string[]) => void}) {
    const withLeds = (devices.value ?? []).filter((d) => d.id !== me && profileOf(d.model)?.leds);
    const name = (id: string) => withLeds.find((d) => d.id === id)?.name ?? "A device Studio doesn't list";
    const others = value.filter((id) => id !== me);
    return (
        <div class="picker also-on">
            {others.map((id) => (
                <span class="pick-chip t-small">
                    {name(id)}
                    <button type="button" class="pick-x" aria-label={`Not on ${name(id)}`} onClick={() => onChange(value.filter((x) => x !== id))}>
                        <Icon name="x" size={12} />
                    </button>
                </span>
            ))}
            <select
                class="select"
                aria-label="Show it on another device too"
                value=""
                onChange={(e) => {
                    const id = (e.target as HTMLSelectElement).value;
                    if (id) onChange([...value, id]);
                }}
            >
                <option value="">{others.length ? "And on…" : "Only this device; add another…"}</option>
                {withLeds
                    .filter((d) => !value.includes(d.id))
                    .map((d) => (
                        <option value={d.id}>
                            {d.name}
                            {d.area ? ` · ${d.area}` : ""}
                        </option>
                    ))}
            </select>
        </div>
    );
}

/** One alert's editor: what it watches, how it shows, where, and how bright, by day and at night. */
function AlertEditor({
    d,
    cat,
    editing,
    busy,
    error,
    onChange,
    onSave,
    onCancel,
}: {
    d: DeviceDetail;
    cat: CatalogueJson;
    editing: Editing;
    busy: boolean;
    error: string | null;
    onChange: (e: Editing) => void;
    onSave: () => void;
    onCancel: () => void;
}) {
    const a = editing.alert;
    const set = (patch: Partial<LedAlert>) => onChange({...editing, alert: {...a, ...patch}});
    const input = (key: string) => cat.inputs[key];
    const number = (key: string, field: keyof LedAlert) => (
        <SettingControl input={input(key)} value={a[field]} onChange={(v) => set({[field]: v} as Partial<LedAlert>)} />
    );
    const colours = ((input("color")?.selector.options ?? []) as string[]).filter((c) => typeof c === "string");
    const problems = alertProblems(a);
    return (
        <section class="card alert-editor" aria-label={editing.id ? `Editing ${editing.alias}` : "A new LED alert"}>
            <div class="card-head">
                <h3>{editing.id ? editing.alias : "A new LED alert"}</h3>
            </div>
            <Row label="Name">
                <input
                    class="text-input"
                    type="text"
                    value={editing.alias}
                    placeholder="Garage door open"
                    aria-label="Name"
                    onInput={(e) => onChange({...editing, alias: (e.target as HTMLInputElement).value})}
                />
            </Row>
            <Row label="When any of" help={input("watch_entities")?.description}>
                <EntityPicker value={a.watch} onChange={(watch) => set({watch})} placeholder="Pick what it watches…" />
            </Row>
            <Row label="is" help={input("trigger_to")?.description}>
                <input
                    class="small-input"
                    type="text"
                    list="alert-states"
                    value={a.state}
                    aria-label="In this state"
                    onInput={(e) => set({state: (e.target as HTMLInputElement).value})}
                />
                <datalist id="alert-states">
                    {["on", "open", "unlocked", "home", "off", "playing"].map((s) => (
                        <option value={s} />
                    ))}
                </datalist>
            </Row>
            <Row label="Show it" help={input("hold")?.description}>
                <Seg
                    label="Show it"
                    value={a.hold}
                    onChange={(hold) => set({hold})}
                    options={[
                        {v: "until_clear", label: "Until it clears"},
                        {v: "cycles", label: "A number of times"},
                    ]}
                />
            </Row>
            {a.hold === "until_clear" ? (
                <Row label="Blink first" help={input("lead_in")?.description}>
                    <span class="inline-row">
                        {number("lead_in", "leadIn")}
                        <span class="t-small muted">times, then the effect until it clears (0: straight to it)</span>
                    </span>
                </Row>
            ) : (
                <Row label="Times" help={input("count")?.description}>
                    {number("count", "count")}
                </Row>
            )}
            <Row label="Effect" help={input("effect")?.description}>
                {number("effect", "effect")}
            </Row>
            <Row label="Colour" help={input("color")?.description}>
                <AlertColour value={a.color} options={colours} onChange={(color) => set({color})} />
            </Row>
            <Row label="LEDs" help="On every device it shows on, by Button number.">
                <LedPicks value={a.buttons} labels={d.buttons.map((b) => b.label)} model={d.model} onChange={(buttons) => set({buttons})} />
            </Row>
            <Row label="Step time" help={input("speed")?.description}>
                {number("speed", "speed")}
            </Row>
            <Row label="Brightness" help={input("brightness")?.description}>
                {number("brightness", "brightness")}
            </Row>
            <Row label="At night" help={`${input("night_entity")?.description ?? ""} ${input("night_brightness")?.description ?? ""}`}>
                <span class="inline-row">
                    <EntityPicker
                        value={a.night ? [a.night] : []}
                        multiple={false}
                        domains={NIGHT_DOMAINS}
                        onChange={(v) => set({night: v[0] ?? ""})}
                        placeholder="Night: an entity on at night…"
                    />
                    {a.night && number("night_brightness", "nightBrightness")}
                    {a.night && <span class="t-small muted">0: as by day</span>}
                </span>
            </Row>
            <Row label="Priority" help={input("priority")?.description}>
                {number("priority", "priority")}
            </Row>
            <Row label="Also on" help="Other Control4 devices that show the same alert.">
                <AlsoOn value={a.devices} me={d.id} onChange={(devices) => set({devices})} />
            </Row>
            <details class="more" open={a.mute.length > 0 || a.duration > 0}>
                <summary class="t-small">More options</summary>
                <Row label="Mute" help={input("mute_entity")?.description}>
                    <EntityPicker
                        value={a.mute}
                        domains={["input_boolean", "switch"]}
                        onChange={(mute) => set({mute})}
                        placeholder="A switch that silences it…"
                    />
                </Row>
                <Row label="Give up after" help={input("duration")?.description}>
                    {number("duration", "duration")}
                </Row>
            </details>
            {(error || problems.length > 0) && (
                <div class="chips problems">
                    {error && (
                        <Chip tone="bad" icon="alert">
                            {error}
                        </Chip>
                    )}
                    {problems.map((p) => (
                        <Chip tone="warn">{p}</Chip>
                    ))}
                </div>
            )}
            <div class="row-action">
                <button type="button" class="btn" onClick={onCancel} disabled={busy}>
                    Cancel
                </button>
                <button type="button" class="btn primary" onClick={onSave} disabled={busy || problems.length > 0 || !editing.alias.trim()}>
                    {busy ? "Saving…" : editing.id ? "Save the alert" : "Add the alert"}
                </button>
            </div>
        </section>
    );
}

/**
 * Says when Home Assistant has no c4_kp_led_notify, or another copy of it, with an install of Studio's, and the earlier
 * copies Studio has kept, to put one back.
 */
function AlertBlueprintBanner({needed}: {needed: boolean}) {
    const [busy, setBusy] = useState(false);
    const earlier = useEarlierCopies("c4_kp_led_notify");
    const b = alertBlueprint.value;
    if (!b || b.same) return null;
    const missing = !b.readable;
    const install = async () => {
        const ok = await confirmIt({
            title: "Install Studio's LED alert blueprint?",
            body: `This ${missing ? "adds" : "replaces"} blueprints/automation/${b.path} in Home Assistant${missing ? "" : " with the copy"} from Control4 Studio ${b.bundledVersion}, and reloads automations.${missing ? "" : " Every c4_kp_led_notify automation then runs on it. The copy it replaces is kept, and can be put back."}`,
            confirm: "Install",
            danger: !missing,
        });
        if (!ok) return;
        setBusy(true);
        const err = await installAlertBlueprint();
        setBusy(false);
        toast(err ?? "c4_kp_led_notify installed; automations reloaded", err ? "error" : "ok");
    };
    const newer = b.onlyBundled.length ? ` Its alerts can't blink first or dim at night until it is (${b.onlyBundled.join(", ")}).` : "";
    return (
        <div class={`banner ${missing && !needed ? "info" : "warn"} blueprint-banner`}>
            <span>
                {missing
                    ? `Home Assistant doesn't have Studio's c4_kp_led_notify blueprint (or Studio can't read it)${needed ? ": install it to add an alert." : "."}`
                    : `Home Assistant's c4_kp_led_notify blueprint differs from the one Studio was built with (Control4 Studio ${b.bundledVersion}).${newer}`}
                {earlier.link}
            </span>
            <button type="button" class="btn small" onClick={install} disabled={busy}>
                {busy ? "Installing…" : "Install Studio's copy"}
            </button>
            {earlier.list}
        </div>
    );
}

/** The device's LED alerts, and their editor. `onChanged` reads the page again after a save or a removal. */
export function LedAlerts({d, alerts, onChanged}: {d: DeviceDetail; alerts: LoadedAlert[]; onChanged: () => Promise<unknown>}) {
    const cat = alertCatalogue.value;
    const [editing, setEditing] = useState<Editing | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        setEditing(null);
        setError(null);
        loadAlertBlueprint();
    }, [d.id]);
    // the alert being edited was deleted in Home Assistant, or on another page
    const gone = !!editing?.id && !alerts.some((a) => a.id === editing.id);
    useEffect(() => {
        if (!gone) return;
        toast(`“${editing?.alias}” isn't on this device any more: its changes are dropped`, "warn");
        setEditing(null);
        setError(null);
    }, [gone]);
    if (!cat) return null;
    const catalogueOf = {inputs: new Map(Object.entries(cat.inputs)), sections: cat.sections};
    const labels = d.buttons.map((b) => b.label);
    const live = meta.value?.mode === "live";

    const start = (e: Editing) => {
        setError(null);
        setEditing(structuredClone(e));
    };
    const save = async () => {
        if (!editing) return;
        setBusy(true);
        setError(null);
        const r = await saveAlert(d.id, editing);
        setBusy(false);
        if (!r.ok) return setError(r.error);
        toast(r.created ? "Alert added: its automation is made and running" : "Alert saved", "ok");
        setEditing(null);
        await onChanged();
    };
    const remove = async (a: LoadedAlert) => {
        const shared = a.alsoOn.length > 0;
        const ok = await confirmIt({
            title: shared ? `Take “${a.alias}” off ${d.name}?` : `Delete “${a.alias}”?`,
            body: shared
                ? `It keeps showing on ${a.alsoOn.map((o) => o.name).join(", ")}.`
                : "It shows on this device only, so its automation is deleted from Home Assistant. Studio keeps a copy in the add-on's backups.",
            confirm: shared ? "Take it off" : "Delete",
            danger: !shared,
        });
        if (!ok) return;
        setBusy(true);
        const r = await removeAlert(d.id, a.id, a.baseHash);
        setBusy(false);
        if (!r.ok) return toast(r.error, "error");
        toast(r.deleted ? "Alert deleted" : `Off ${d.name}; still on the others`, "ok");
        if (editing?.id === a.id) setEditing(null);
        await onChanged();
    };

    return (
        <section class="led-alerts" aria-label="LED alerts">
            <div class="section-head">
                <h2 class="section-title">LED alerts</h2>
                {!editing && (
                    <button
                        type="button"
                        class="btn small"
                        onClick={() => start({alias: "", alert: newAlert(d.id, catalogueOf), baseHash: "none"})}
                        disabled={busy}
                    >
                        <Icon name="plus" size={14} /> Add an alert
                    </button>
                )}
            </div>
            <AlertBlueprintBanner needed={alerts.length === 0} />
            {alerts.length === 0 && !editing && (
                <p class="small muted">
                    None yet. An alert shows on this device's LEDs while something is in a state: a door left open, the washer finished, the alarm armed.
                </p>
            )}
            <div class="alert-list">
                {alerts.map((a) =>
                    editing?.id === a.id ? (
                        <AlertEditor
                            key={a.id}
                            d={d}
                            cat={cat}
                            editing={editing}
                            busy={busy}
                            error={error}
                            onChange={setEditing}
                            onSave={save}
                            onCancel={() => setEditing(null)}
                        />
                    ) : (
                        <div class="card alert-row" key={a.id}>
                            <span class="dot" style={{background: a.alert.effect === "rainbow" ? undefined : swatch(a.alert.color)}} aria-hidden="true" />
                            <div class="alert-text">
                                <div class="alert-name">
                                    <strong>{a.alias}</strong>
                                    {!a.enabled && <Chip tone="warn">turned off</Chip>}
                                    {a.alsoOn.length > 0 && (
                                        <Chip tone="info" icon="link">
                                            Also on {a.alsoOn.map((o) => o.name).join(", ")}
                                        </Chip>
                                    )}
                                </div>
                                <span class="t-small muted">{alertSummary(a.alert, labels, d.model, nameOf)}</span>
                            </div>
                            <div class="alert-actions">
                                {live && (
                                    <a
                                        class="icon-btn"
                                        href={`/config/automation/edit/${encodeURIComponent(a.id)}`}
                                        target="_top"
                                        title="Open in Home Assistant"
                                    >
                                        <Icon name="external" size={16} />
                                    </a>
                                )}
                                <button
                                    type="button"
                                    class="btn small"
                                    disabled={busy || !!editing}
                                    onClick={() => start({id: a.id, alias: a.alias, alert: a.alert, baseHash: a.baseHash})}
                                >
                                    <Icon name="pencil" size={14} /> Edit
                                </button>
                                <button type="button" class="btn small" disabled={busy || !!editing} onClick={() => remove(a)}>
                                    <Icon name="trash" size={14} /> {a.alsoOn.length ? "Take off" : "Delete"}
                                </button>
                            </div>
                        </div>
                    ),
                )}
                {editing && !editing.id && (
                    <AlertEditor
                        d={d}
                        cat={cat}
                        editing={editing}
                        busy={busy}
                        error={error}
                        onChange={setEditing}
                        onSave={save}
                        onCancel={() => setEditing(null)}
                    />
                )}
            </div>
        </section>
    );
}
