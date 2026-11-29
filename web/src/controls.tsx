// The editor's controls: an entity picker, the LED colour picker, an action editor (none, the simple forms, a Scene,
// or YAML), the Scene editor, and a setting's control drawn from its blueprint selector.
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from "preact/hooks";
import {parse, stringify} from "yaml";
import type {CatalogueInput} from "../../src/model/catalogue";
import type {Action, SceneLight} from "../../src/model/device-config";
import {SAME_AS_DAY} from "../../src/model/led-preview";
import {menuFlips, pageRight} from "../../src/model/menu-place";
import {PALETTE} from "../../src/model/profiles";
import {
    type PlainValue,
    readSimple,
    SIMPLE_DOMAINS,
    SIMPLE_LABELS,
    SIMPLE_START,
    type SimpleAction,
    type SimpleKind,
    simpleReady,
    writeSimple,
} from "../../src/model/simple-actions";
import {type EntityInfo, entities} from "./api";
import {Icon} from "./kit/icons";
import {Seg, Slider, Toggle} from "./kit/ui";

/** An entity's friendly name, from the entity list. */
export function nameOf(e: string): string {
    return entities.value?.find((x) => x.entity_id === e)?.name ?? e;
}

/** Entities, chosen from Home Assistant's: chips for the chosen, a search for more. */
export function EntityPicker({
    value,
    onChange,
    domains,
    multiple = true,
    placeholder = "Add an entity…",
    exclude = [],
}: {
    value: string[];
    onChange: (v: string[]) => void;
    domains?: string[];
    multiple?: boolean;
    placeholder?: string;
    /** Entities not to offer (already chosen elsewhere). */
    exclude?: string[];
}) {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    // the menu is as wide as its names: one that would run off the page opens from the field's right edge instead
    const [flip, setFlip] = useState(false);
    useEffect(() => {
        if (!open) return;
        const off = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
        document.addEventListener("pointerdown", off);
        return () => document.removeEventListener("pointerdown", off);
    }, [open]);
    const list = entities.value ?? [];
    const query = q.trim().toLowerCase();
    const words = query.split(/\s+/).filter(Boolean);
    // exact names first, then names that start with what was typed, then the rest
    const rank = (e: EntityInfo) => {
        const n = e.name.toLowerCase();
        return n === query || e.entity_id === query ? 0 : n.startsWith(query) ? 1 : 2;
    };
    const matches = list
        .filter((e) => !value.includes(e.entity_id) && !exclude.includes(e.entity_id))
        .filter((e) => !domains || domains.includes(e.entity_id.split(".")[0]))
        .filter((e) => words.every((w) => `${e.name} ${e.entity_id}`.toLowerCase().includes(w)))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, 40);
    // measured again whenever the names shown change, since the menu is as wide as they are
    const shownNames = matches.map((e) => e.entity_id).join(" ");
    useLayoutEffect(() => {
        if (!open || !menu.current || !box.current) return;
        const page = document.querySelector("main");
        const right = page ? pageRight({left: page.getBoundingClientRect().left, clientWidth: page.clientWidth}) : document.documentElement.clientWidth;
        setFlip(menuFlips(box.current.getBoundingClientRect().left, menu.current.offsetWidth, right));
    }, [open, shownNames]);
    const add = (e: EntityInfo) => {
        onChange(multiple ? [...value, e.entity_id] : [e.entity_id]);
        setQ("");
        if (!multiple) setOpen(false);
    };
    return (
        <div class="picker" ref={box}>
            {value.map((e) => (
                <span class="pick-chip t-small" title={e}>
                    {nameOf(e)}
                    <button type="button" class="pick-x" aria-label={`Remove ${nameOf(e)}`} onClick={() => onChange(value.filter((x) => x !== e))}>
                        <Icon name="x" size={12} />
                    </button>
                </span>
            ))}
            {(multiple || value.length === 0) && (
                <input
                    class="pick-input t-small"
                    value={q}
                    placeholder={value.length ? "" : placeholder}
                    onFocus={() => setOpen(true)}
                    onInput={(e) => {
                        setQ((e.target as HTMLInputElement).value);
                        setOpen(true);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && matches[0]) {
                            e.preventDefault();
                            add(matches[0]);
                        } else if (e.key === "Escape") setOpen(false);
                        else if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
                    }}
                />
            )}
            {open && matches.length > 0 && (
                <div class={`pick-menu${flip ? " flip" : ""}`} role="listbox" ref={menu}>
                    {matches.map((e) => (
                        <button type="button" role="option" class="pick-option" onClick={() => add(e)}>
                            <span>{e.name}</span>
                            <small class="t-small">{e.entity_id}</small>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/**
 * One of c4_device's LED colours, as a swatch that opens the palette. A night colour also offers "Same as day"
 * (its default): `day` is the day colour it then shows.
 */
export function ColourPicker({value, onChange, label, day}: {value: string; onChange: (v: string) => void; label: string; day?: string}) {
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        if (!open) return;
        const off = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
        document.addEventListener("pointerdown", off);
        return () => document.removeEventListener("pointerdown", off);
    }, [open]);
    const inherits = day !== undefined && value === SAME_AS_DAY;
    const shown = inherits ? `Same as day` : value;
    return (
        <span class="colour" ref={box}>
            <button
                type="button"
                class={`colour-btn t-small${inherits ? " inherits" : ""}`}
                aria-label={`${label}: ${shown}`}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                <span class="dot" style={{background: PALETTE[inherits ? (day ?? "") : value] ?? "transparent"}} />
                {shown}
            </button>
            {open && (
                <span class="colour-menu" role="listbox" aria-label={label}>
                    {day !== undefined && (
                        <button
                            type="button"
                            role="option"
                            aria-selected={inherits}
                            title={`Same as day (${day})`}
                            class={`swatch-btn same-as-day${inherits ? " current" : ""}`}
                            style={{background: PALETTE[day]}}
                            onClick={() => {
                                onChange(SAME_AS_DAY);
                                setOpen(false);
                            }}
                        >
                            <Icon name="sun" size={12} />
                        </button>
                    )}
                    {Object.entries(PALETTE).map(([name, hex]) => (
                        <button
                            type="button"
                            role="option"
                            aria-selected={name === value}
                            title={name}
                            class={`swatch-btn${name === value ? " current" : ""}`}
                            style={{background: name === "Off" ? undefined : hex}}
                            onClick={() => {
                                onChange(name);
                                setOpen(false);
                            }}
                        >
                            {name === "Off" && <Icon name="x" size={12} />}
                        </button>
                    ))}
                </span>
            )}
        </span>
    );
}

/** A Scene's lights: each one on at a level, or off. Levels are written as brightness_pct. */
export function SceneEditor({lights, onChange}: {lights: SceneLight[]; onChange: (l: SceneLight[]) => void}) {
    const pct = (l: SceneLight) => l.brightness_pct ?? (l.brightness !== undefined ? Math.round(l.brightness / 2.55) : 100);
    const set = (i: number, l: SceneLight) => onChange(lights.map((x, j) => (j === i ? l : x)));
    const fromNow = () =>
        onChange(
            lights.map((l) => {
                const s = entities.value?.find((e) => e.entity_id === l.entity);
                if (s?.state !== "on") return {entity: l.entity, state: "off"};
                const b = s.brightness;
                return typeof b === "number"
                    ? {entity: l.entity, state: "on", brightness_pct: Math.max(1, Math.round(b / 2.55))}
                    : {entity: l.entity, state: "on"};
            }),
        );
    return (
        <div class="scene-editor">
            {lights.map((l, i) => (
                <div class="scene-row">
                    <span class="scene-name" title={l.entity}>
                        {nameOf(l.entity)}
                    </span>
                    <Seg
                        label={`${nameOf(l.entity)} state`}
                        value={l.state}
                        onChange={(v) => set(i, v === "off" ? {entity: l.entity, state: "off"} : {entity: l.entity, state: "on", brightness_pct: 100})}
                        options={[
                            {v: "on", label: "On"},
                            {v: "off", label: "Off"},
                        ]}
                    />
                    {l.state === "on" && l.entity.startsWith("light.") ? (
                        <Slider
                            label="Level"
                            value={pct(l)}
                            min={1}
                            max={100}
                            format={(v) => `${v} %`}
                            onSend={(v) => set(i, {entity: l.entity, state: "on", brightness_pct: v})}
                        />
                    ) : (
                        <span />
                    )}
                    <button type="button" class="icon-btn" aria-label={`Remove ${nameOf(l.entity)}`} onClick={() => onChange(lights.filter((_, j) => j !== i))}>
                        <Icon name="trash" size={16} />
                    </button>
                </div>
            ))}
            <div class="scene-add">
                <EntityPicker
                    value={[]}
                    multiple={false}
                    exclude={lights.map((l) => l.entity)}
                    domains={["light", "switch", "fan", "input_boolean"]}
                    placeholder="Add a light to the Scene…"
                    onChange={(v) => v[0] && onChange([...lights, {entity: v[0], state: "on", ...(v[0].startsWith("light.") ? {brightness_pct: 100} : {})}])}
                />
                {lights.length > 0 && (
                    <button type="button" class="btn small" onClick={fromNow}>
                        Use the lights as they are now
                    </button>
                )}
            </div>
        </div>
    );
}

type ActionForm = "none" | SimpleKind | "scene_levels" | "yaml";

function formOf(a: Action): ActionForm {
    if (a.kind === "none") return "none";
    if (a.kind === "scene") return "scene_levels";
    return readSimple(a.value)?.kind ?? "yaml";
}

/** A YAML box for an action: it changes the action only while the text is a valid list of steps. */
function YamlBox({value, onChange}: {value: unknown; onChange: (v: unknown[]) => void}) {
    const initial = useMemo(() => (value === undefined || (Array.isArray(value) && value.length === 0) ? "" : stringify(value).trimEnd()), [value]);
    const [text, setText] = useState(initial);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => setText(initial), [initial]);
    return (
        <div class="yaml-box">
            <textarea
                class="yaml-input t-code"
                spellcheck={false}
                rows={Math.min(14, Math.max(4, text.split("\n").length + 1))}
                value={text}
                placeholder="- action: light.turn_on&#10;  target:&#10;    entity_id: light.kitchen"
                onInput={(e) => {
                    const t = (e.target as HTMLTextAreaElement).value;
                    setText(t);
                    try {
                        const v = t.trim() ? parse(t) : [];
                        if (!Array.isArray(v)) throw new Error("An action is a list of steps: start each step with “- ”.");
                        setError(null);
                        onChange(v);
                    } catch (err) {
                        setError((err as Error).message.split("\n")[0]);
                    }
                }}
            />
            {error && <span class="field-error t-small">{error}</span>}
        </div>
    );
}

/** A number field with its unit; a value left empty or out of range keeps the one it had (or, if optional, none). */
function NumberField({
    value,
    onChange,
    label,
    unit,
    min,
    max,
    step = 1,
    optional = false,
}: {
    value: number | undefined;
    onChange: (v: number | undefined) => void;
    label: string;
    unit: string;
    min: number;
    max: number;
    step?: number;
    /** Whether it may be left empty (undefined). */
    optional?: boolean;
}) {
    return (
        <span class="number-input">
            <input
                class="small-input"
                type="number"
                aria-label={label}
                min={min}
                max={max}
                step={step}
                value={value === undefined ? "" : String(value)}
                placeholder={optional ? "none" : undefined}
                onChange={(e) => {
                    const t = (e.target as HTMLInputElement).value.trim();
                    if (t === "" && optional) return onChange(undefined);
                    const v = Number(t);
                    if (t !== "" && Number.isFinite(v) && v >= min && v <= max) onChange(v);
                }}
            />
            <span class="muted">{unit}</span>
        </span>
    );
}

/** A typed value back to a plain value: a number or true / false as such, anything else as text. */
function plainOf(text: string): PlainValue {
    if (/^-?\d+(\.\d+)?$/.test(text.trim())) return Number(text);
    if (text === "true" || text === "false") return text === "true";
    return text;
}

/** An event's data or a script's variables: a name and a plain value per row. */
function DataRows({value, onChange, label}: {value: Record<string, PlainValue> | undefined; onChange: (v: Record<string, PlainValue>) => void; label: string}) {
    // the rows are kept here, so a row whose name is still empty isn't lost before it can be written
    const [rows, setRows] = useState<[string, string][]>(() => Object.entries(value ?? {}).map(([k, v]) => [k, String(v)]));
    const put = (next: [string, string][]) => {
        setRows(next);
        onChange(Object.fromEntries(next.filter(([k]) => k.trim()).map(([k, v]) => [k.trim(), plainOf(v)])));
    };
    return (
        <div class="data-rows">
            <span class="field-help">{label}</span>
            {rows.map(([k, v], i) => (
                <span class="data-row">
                    <input
                        class="small-input"
                        type="text"
                        aria-label={`${label}: name ${i + 1}`}
                        placeholder="name"
                        value={k}
                        onChange={(e) => put(rows.map((r, j) => (j === i ? [(e.target as HTMLInputElement).value, r[1]] : r)))}
                    />
                    <input
                        class="text-input"
                        type="text"
                        aria-label={`${label}: value ${i + 1}`}
                        placeholder="value"
                        value={v}
                        onChange={(e) => put(rows.map((r, j) => (j === i ? [r[0], (e.target as HTMLInputElement).value] : r)))}
                    />
                    <button type="button" class="icon-btn" aria-label={`Remove ${k || "this row"}`} onClick={() => put(rows.filter((_, j) => j !== i))}>
                        <Icon name="x" size={14} />
                    </button>
                </span>
            ))}
            <button type="button" class="btn small" onClick={() => setRows([...rows, ["", ""]])}>
                <Icon name="plus" size={14} /> Add
            </button>
        </div>
    );
}

/** What a simple form takes besides its entities: a level and a fade, a fan's speed, an event's type and data, a script's variables. */
function SimpleFields({a, put}: {a: SimpleAction; put: (a: SimpleAction) => void}) {
    if (a.kind === "light_level")
        return (
            <span class="simple-fields t-small">
                Level <NumberField label="Level" unit="%" min={1} max={100} value={a.level} onChange={(level) => put({...a, level: level ?? a.level})} />
                Fade <NumberField label="Fade" unit="s" min={0} max={300} step={0.5} optional value={a.fade} onChange={(fade) => put({...a, fade})} />
            </span>
        );
    if (a.kind === "fan_speed") {
        const from = a.speedFrom !== undefined;
        return (
            <div class="simple-fields t-small">
                <Seg
                    label="Speed"
                    value={from ? "from" : "fixed"}
                    onChange={(v) => put(v === "from" ? {...a, speedFrom: a.speedFrom ?? ""} : {...a, speedFrom: undefined})}
                    options={[
                        {v: "fixed", label: "A set speed"},
                        {v: "from", label: "From a helper"},
                    ]}
                />
                {from && (
                    <EntityPicker
                        value={a.speedFrom ? [a.speedFrom] : []}
                        multiple={false}
                        domains={["input_number", "number"]}
                        placeholder="The helper whose value is the speed…"
                        onChange={(v) => put({...a, speedFrom: v[0] ?? ""})}
                    />
                )}
                <span>
                    {from ? "Until it has a value " : "Speed "}
                    <NumberField label="Speed" unit="%" min={1} max={100} value={a.speed} onChange={(speed) => put({...a, speed: speed ?? a.speed})} />
                </span>
            </div>
        );
    }
    if (a.kind === "event")
        return (
            <div class="simple-fields t-small">
                <input
                    class="text-input"
                    type="text"
                    aria-label="Event type"
                    placeholder="Event type, e.g. bath_fan_manual"
                    value={a.event ?? ""}
                    onChange={(e) => put({...a, event: (e.target as HTMLInputElement).value.trim()})}
                />
                <DataRows label="Its data (optional)" value={a.data} onChange={(data) => put({...a, data})} />
            </div>
        );
    if (a.kind === "script") return <DataRows label="Variables for the script (optional)" value={a.data} onChange={(data) => put({...a, data})} />;
    return null;
}

/** An action input: none, one of the simple forms, a Scene of levels, or YAML. */
export function ActionEditor({
    action,
    onChange,
    allowScene = true,
    roomNight,
}: {
    action: Action;
    onChange: (a: Action) => void;
    allowScene?: boolean;
    /** A tap count's row: c4_device's Room Night Mode is offered too, which replaces the action while it is chosen. */
    roomNight?: {on: boolean; set: (on: boolean) => void};
}) {
    // A simple form not filled in enough to write anything yet (no entity, no event type) is remembered here.
    const [pending, setPending] = useState<SimpleAction | null>(null);
    const read = action.kind === "yaml" ? readSimple(action.value) : undefined;
    const simple = roomNight?.on ? undefined : (read ?? (pending && action.kind === "none" ? pending : undefined));
    const form: ActionForm | "room_night" = roomNight?.on ? "room_night" : simple ? simple.kind : formOf(action);
    const options: [ActionForm | "room_night", string][] = [
        ["none", "Nothing"],
        ...(roomNight ? ([["room_night", "Room Night Mode"]] as [ActionForm | "room_night", string][]) : []),
        ...(Object.entries(SIMPLE_LABELS) as [SimpleKind, string][]),
        ...(allowScene ? ([["scene_levels", "A Scene: lights at levels"]] as [ActionForm, string][]) : []),
        ["yaml", "Something else (YAML)"],
    ];
    const put = (a: SimpleAction) => {
        if (simpleReady(a)) {
            setPending(null);
            onChange({kind: "yaml", value: writeSimple(a)});
        } else {
            setPending(a);
            onChange({kind: "none"});
        }
    };
    const switchTo = (f: ActionForm | "room_night") => {
        setPending(null);
        if (f === "room_night") {
            // Room Night Mode replaces the action: none is kept behind it
            onChange({kind: "none"});
            roomNight?.set(true);
            return;
        }
        if (roomNight?.on) roomNight.set(false);
        if (f === "none") onChange({kind: "none"});
        else if (f === "scene_levels") onChange({kind: "scene", lights: []});
        else if (f === "yaml") onChange({kind: "yaml", value: action.kind === "yaml" ? action.value : []});
        else {
            // the entities picked so far come along where the new form takes them
            const domains = SIMPLE_DOMAINS[f];
            const kept = (simple?.entities ?? []).filter((e) => domains === undefined || domains.some((d) => e.startsWith(`${d}.`)));
            put({kind: f, entities: kept, ...SIMPLE_START[f]});
        }
    };
    const domains = simple ? SIMPLE_DOMAINS[simple.kind] : undefined;
    return (
        <div class="action-editor">
            <select
                class="select"
                value={form}
                aria-label="What it does"
                onChange={(e) => switchTo((e.target as HTMLSelectElement).value as ActionForm | "room_night")}
            >
                {options.map(([v, label]) => (
                    <option value={v}>{label}</option>
                ))}
            </select>
            {form === "room_night" && (
                <span class="field-help">
                    Toggles the room's Night Mode (its room_night switches, and those of this button's lights' rooms), turns this button's lights off and blinks
                    to confirm: blue into night, green back to normal, red with no switch.
                </span>
            )}
            {form === "scene_levels" && action.kind === "scene" && (
                <SceneEditor lights={action.lights} onChange={(lights) => onChange({kind: "scene", lights})} />
            )}
            {simple && domains?.length !== 0 && <EntityPicker value={simple.entities} domains={domains} onChange={(entities) => put({...simple, entities})} />}
            {simple && <SimpleFields a={simple} put={put} />}
            {form !== "none" && !simple && action.kind === "yaml" && <YamlBox value={action.value} onChange={(v) => onChange({kind: "yaml", value: v})} />}
            {simple && !simpleReady(simple) && (
                <span class="field-help">
                    {simple.kind === "event" ? "Type the event's type, or it does nothing." : "Pick at least one, or the action does nothing."}
                </span>
            )}
        </div>
    );
}

/** A device-wide setting's control, drawn from its blueprint selector. */
export function SettingControl({input, value, onChange}: {input: CatalogueInput; value: unknown; onChange: (v: unknown) => void}) {
    const sel = input.selector as Record<string, unknown>;
    if (input.selectorKind === "boolean") return <Toggle on={value === true} onChange={onChange} label={input.name} />;
    if (input.selectorKind === "select") {
        const options = (sel.options ?? []) as (string | {label: string; value: string})[];
        return (
            <select class="select" value={String(value ?? "")} aria-label={input.name} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
                {options.map((o) => (typeof o === "string" ? <option value={o}>{o}</option> : <option value={o.value}>{o.label}</option>))}
            </select>
        );
    }
    if (input.selectorKind === "number") {
        const unit = sel.unit_of_measurement as string | undefined;
        return (
            <span class="number-input">
                <input
                    class="small-input"
                    type="number"
                    aria-label={input.name}
                    min={sel.min as number}
                    max={sel.max as number}
                    step={(sel.step as number) ?? 1}
                    value={value === undefined || value === null ? "" : String(value)}
                    onChange={(e) => {
                        const v = Number((e.target as HTMLInputElement).value);
                        if (Number.isFinite(v)) onChange(v);
                    }}
                />
                {unit && <span class="muted">{unit}</span>}
            </span>
        );
    }
    if (input.selectorKind === "time")
        return (
            <input
                class="small-input time-input"
                type="time"
                step={1}
                aria-label={input.name}
                value={String(value ?? "")}
                onChange={(e) => {
                    const v = (e.target as HTMLInputElement).value;
                    onChange(v.length === 5 ? `${v}:00` : v);
                }}
            />
        );
    if (input.selectorKind === "entity") {
        const multiple = (sel as {multiple?: boolean}).multiple === true;
        const domain = (sel as {domain?: string | string[]}).domain;
        const list = Array.isArray(value) ? (value as string[]) : value ? [String(value)] : [];
        // a single entity left empty goes back to the input's own empty value ([] in the remote blueprints, else "")
        const empty = Array.isArray(input.default) ? [] : "";
        return (
            <EntityPicker
                value={list}
                multiple={multiple}
                domains={domain ? ([] as string[]).concat(domain) : undefined}
                onChange={(v) => onChange(multiple ? v : (v[0] ?? empty))}
            />
        );
    }
    if (input.selectorKind === "text")
        return (
            <input
                class="text-input"
                type="text"
                aria-label={input.name}
                value={String(value ?? "")}
                onChange={(e) => onChange((e.target as HTMLInputElement).value)}
            />
        );
    if (input.selectorKind === "color_rgb") {
        const rgb = Array.isArray(value) && value.length === 3 ? (value as number[]) : [255, 255, 255];
        const hex = `#${rgb
            .map((c) =>
                Math.max(0, Math.min(255, Math.round(c)))
                    .toString(16)
                    .padStart(2, "0"),
            )
            .join("")}`;
        return (
            <input
                class="colour-input"
                type="color"
                aria-label={input.name}
                value={hex}
                onChange={(e) => {
                    const h = (e.target as HTMLInputElement).value;
                    onChange([1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)));
                }}
            />
        );
    }
    return <span class="muted">{String(value ?? "—")}</span>;
}
