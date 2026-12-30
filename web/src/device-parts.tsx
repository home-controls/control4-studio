// Parts of the device page: the live button list under the drawing (each button's LED, what it does and whether
// what it controls is on now), the finish picker, the Tap mode as cards, a keycap's engraving, and the other
// automations that use the device.
import {useEffect, useState} from "preact/hooks";
import {DEFAULT_FINISH, ENGRAVING_MAX, FINISHES} from "../../src/model/appearance";
import type {CatalogueInput} from "../../src/model/catalogue";
import type {LoadState} from "../../src/model/live-state";
import {type OtherUse, useSummary} from "../../src/model/other-automations";
import type {DrawnButton} from "../../src/model/preview";
import {ledHex} from "../../src/model/profiles";
import {SettingControl} from "./controls";
import {Icon} from "./kit/icons";

/** Each load and what it is doing, a line each ("Kitchen: Off"): what "1 of 2 on" is made of. */
export function loadTitle(load: LoadState): string {
    return (load.parts ?? []).map((p) => `${p.name}: ${p.text}`).join("\n");
}

/** What a button's loads are doing, as a small pill: lit when anything is on; hovering it lists each load. */
export function LoadPill({load}: {load: LoadState | null | undefined}) {
    if (!load) return null;
    const tone = load.unavailable === load.total ? "gone" : load.on > 0 ? "on" : "off";
    return (
        <span class={`load-pill ${tone}${load.total > 1 ? " several" : ""}`} title={loadTitle(load) || undefined}>
            <span class="load-dot" />
            {load.text}
            {load.level !== undefined && (
                <span class="load-level" aria-hidden="true">
                    <span style={{width: `${load.level}%`}} />
                </span>
            )}
        </span>
    );
}

/** An LED as a small lit dot, in its colour and brightness; its title says when it is an LED alert or the Fault colour. */
export function LedDot({led}: {led: DrawnButton["led"]}) {
    if (!led) return <span class="led-dot none" title="c4_device drives no LED here" />;
    const off = led.colour === "Off" || led.brightness <= 0;
    const hex = ledHex(led.colour);
    const why = led.alert ? ` (LED alert: ${led.alert.name})` : led.fault ? " (the Fault colour)" : "";
    return (
        <span
            class={`led-dot${off ? " off" : ""}`}
            title={off ? `LED off${why}` : `LED ${led.colour}, ${led.brightness}%${why}`}
            style={
                off
                    ? undefined
                    : {background: hex, boxShadow: `0 0 ${2 + led.brightness / 12}px ${hex}`, opacity: 0.55 + 0.45 * Math.min(1, led.brightness / 100)}
            }
        />
    );
}

/**
 * Every button of the device, live: its LED, its name and engraving, what a tap does, and what that controls is doing
 * now. A click picks the button; pointing at one marks its key on the drawing.
 */
export function ButtonList({
    buttons,
    selected,
    onSelect,
    onPoint,
}: {
    buttons: DrawnButton[];
    selected: number;
    onSelect: (n: number) => void;
    onPoint: (n: number | null) => void;
}) {
    return (
        <ul class="button-list" aria-label="Buttons, live">
            {buttons.map((b) => (
                <li key={b.number}>
                    <button
                        type="button"
                        class={`button-row${b.number === selected ? " current" : ""}${b.problem ? " problem" : ""}`}
                        aria-current={b.number === selected}
                        onClick={() => onSelect(b.number)}
                        onMouseEnter={() => onPoint(b.number)}
                        onMouseLeave={() => onPoint(null)}
                        onFocus={() => onPoint(b.number)}
                        onBlur={() => onPoint(null)}
                    >
                        <LedDot led={b.led} />
                        <span class="button-row-text">
                            <span class="button-row-name t-small">
                                <b>{b.label}</b>
                                {b.caption && b.caption !== b.label && <span class="muted"> · {b.caption}</span>}
                            </span>
                            <span class="button-row-does t-small">
                                {b.problem && <Icon name="alert" size={12} />}
                                {b.does}
                            </span>
                        </span>
                        <LoadPill load={b.load} />
                    </button>
                </li>
            ))}
        </ul>
    );
}

/** The device's finish, as swatches; a pick is kept at once (it changes only the drawings). */
export function FinishPicker({value, onChange, busy}: {value: string | undefined; onChange: (finish: string) => void; busy?: boolean}) {
    const current = value && FINISHES[value] ? value : DEFAULT_FINISH;
    return (
        <div class="finish-picker">
            <span class="t-small muted">Finish</span>
            <span class="finishes" role="radiogroup" aria-label="Finish">
                {Object.entries(FINISHES).map(([name, f]) => (
                    // biome-ignore lint/a11y/useSemanticElements: a swatch, not a form's radio input; role and aria-checked say what it is
                    <button
                        type="button"
                        role="radio"
                        aria-checked={name === current}
                        aria-label={name}
                        title={name}
                        disabled={busy}
                        class={`finish${name === current ? " current" : ""}`}
                        style={{background: `linear-gradient(160deg, ${f.cap[0]}, ${f.plate[1]})`, borderColor: f.line}}
                        onClick={() => name !== current && onChange(name)}
                    />
                ))}
            </span>
            <span class="t-small finish-name">{current}</span>
        </div>
    );
}

/** The Tap modes c4_device offers, as the editor shows them: an icon, a short name and what it does. */
const MODE_CARDS: Record<string, {icon: string; title: string; hint: string}> = {
    toggle: {icon: "toggle", title: "Toggle", hint: "On if they're off, off if they're on"},
    on: {icon: "bulb", title: "Turn on", hint: "Always turns them on"},
    off: {icon: "power", title: "Turn off", hint: "Always turns them off"},
    brighten: {icon: "sun", title: "Brighten", hint: "On, then brighter with each tap"},
    dim: {icon: "moon", title: "Dim", hint: "Dimmer with each tap, then off"},
    room_off: {icon: "home", title: "Room off", hint: "Every button's lights and the Room extras off"},
    room_master: {icon: "groups", title: "Room master", hint: "Off if anything is on, else all on"},
    scene: {icon: "frames", title: "Scene", hint: "Sets lights to levels; LED lit while it's set"},
};

/** The Tap mode as cards, one per option the blueprint offers. */
export function TapModes({value, options, onChange}: {value: string; options: {value: string; label: string}[]; onChange: (v: string) => void}) {
    return (
        <div class="tap-modes" role="radiogroup" aria-label="What a tap does">
            {options.map((o) => {
                const card = MODE_CARDS[o.value] ?? {icon: "toggle", title: o.label, hint: ""};
                const on = o.value === value;
                return (
                    // biome-ignore lint/a11y/useSemanticElements: a card that picks a mode; role and aria-checked say what it is
                    <button
                        type="button"
                        role="radio"
                        aria-checked={on}
                        class={`tap-mode${on ? " current" : ""}`}
                        title={o.label}
                        aria-label={card.hint ? `${card.title}: ${card.hint}` : card.title}
                        onClick={() => !on && onChange(o.value)}
                    >
                        <Icon name={card.icon} size={18} />
                        <span class="tap-mode-text">
                            <b class="t-small">{card.title}</b>
                            {card.hint && <small class="t-small">{card.hint}</small>}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

/** A keycap's engraving: kept when the field is left or Enter is pressed; empty goes back to Studio's own label. */
export function EngravingField({value, placeholder, onSave}: {value: string; placeholder: string; onSave: (text: string) => void}) {
    const [text, setText] = useState(value);
    useEffect(() => setText(value), [value]);
    const commit = () => {
        const t = text.replace(/\s+/g, " ").trim();
        if (t !== value) onSave(t);
    };
    return (
        <span class="engraving-field">
            <input
                class="small-input engraving-input"
                value={text}
                maxLength={ENGRAVING_MAX}
                placeholder={placeholder ? `${placeholder} (automatic)` : "What's printed on the key"}
                aria-label="Engraving"
                onInput={(e) => setText((e.target as HTMLInputElement).value)}
                onBlur={commit}
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        commit();
                    } else if (e.key === "Escape") setText(value);
                }}
            />
            <small class="t-small muted">Only changes the drawing here; the keypad itself is unchanged.</small>
        </span>
    );
}

/**
 * What the paddle (or, on a `keypad` with a load of its own, each button) does, read from the device's own setting
 * ("Paddle controls local load", or each half's or button's behaviour), and the other switches that work the same light: a pseudo 3-way's partners. On a model that switches a
 * load, `keepLoad` is its "Keep its own load on" setting, shown here.
 */
export function PaddleMode({
    paddle,
    keypad = false,
    labels,
    sharedWith,
    keepLoad,
}: {
    paddle: readonly (boolean | null)[];
    keypad?: boolean;
    labels: string[];
    sharedWith: {id: string; name: string}[];
    keepLoad?: KeepLoadSetting;
}) {
    const known = paddle.filter((x) => x !== null);
    const all = (v: boolean) => known.length === paddle.length && known.every((x) => x === v);
    const text = all(true)
        ? keypad
            ? "Each button switches the keypad's own load, besides what is set here. To have one work its Targets only, set its position's button behaviour to event_only, under the device's own settings."
            : "The paddle switches its own load."
        : all(false)
          ? keypad
              ? "No button switches the keypad's own load: each works its Targets only."
              : "The paddle doesn't switch its own load: it works its Targets, like a keypad or the far end of a 3-way."
          : known.length
            ? paddle
                  .map((x, i) => (x === null ? null : `${labels[i]} ${x ? "switches its own load" : "works its Targets only"}`))
                  .filter(Boolean)
                  .join("; ")
                  .concat(".")
            : null;
    if (!text && sharedWith.length === 0 && !keepLoad) return null;
    return (
        <div class="paddle-mode t-small">
            {text && (
                <p>
                    <Icon name={all(false) ? "keypad" : "bulb"} size={14} /> {text}
                </p>
            )}
            {sharedWith.length > 0 && (
                <p>
                    <Icon name="link" size={14} /> Works the same light as{" "}
                    {sharedWith.map((s, i) => (
                        <>
                            {i > 0 && (i === sharedWith.length - 1 ? " and " : ", ")}
                            <a href={`#/device/${s.id}`}>{s.name}</a>
                        </>
                    ))}
                    .
                </p>
            )}
            {keepLoad && (
                <KeepLoadOn {...keepLoad} free={all(false)} by={keypad ? "no button switches its own load" : "the paddle doesn't switch its own load"} />
            )}
        </div>
    );
}

/** c4_device's "Keep its own load on" (a boolean input), drawn from its selector. */
export interface KeepLoadSetting {
    input: CatalogueInput;
    value: unknown;
    onChange: (v: unknown) => void;
}

/**
 * "Keep its own load on", beside what the paddle does: for a dimmer or switch whose load only powers smart bulbs (or a
 * fan). It acts only while nothing on the device switches the load (`free`; `by` says it in words), which it says
 * when something does.
 */
function KeepLoadOn({input, value, onChange, free, by}: KeepLoadSetting & {free: boolean; by: string}) {
    const note = !free
        ? `Only while ${by}.`
        : value === true
          ? "If the load goes off, it is turned back on after 5 s, for the smart bulbs on it."
          : "For a load that only powers smart bulbs (or a fan): turned back on if it goes off.";
    return (
        <div class="keep-load" title={input.description}>
            <SettingControl input={input} value={value} onChange={onChange} />
            <span>
                <span class="keep-load-name">{input.name}</span> <span class="muted">{note}</span>
            </span>
        </div>
    );
}

/** Another automation by name, in quotes: a link to Home Assistant's editor where it can open it, and whether it is off. */
export function AutomationName({use, live}: {use: OtherUse; live: boolean}) {
    const name = `“${use.alias}”`;
    return (
        <>
            {live && use.id ? (
                <a href={`/config/automation/edit/${encodeURIComponent(use.id)}`} target="_top">
                    {name}
                </a>
            ) : (
                <span class="automation-name">{name}</span>
            )}
            {!use.enabled && <span class="muted"> (turned off)</span>}
        </>
    );
}

/** `a`, `a and b`, `a, b and c` of automation names. */
export function AutomationNames({uses, live}: {uses: readonly OtherUse[]; live: boolean}) {
    return (
        <>
            {uses.map((u, i) => (
                <>
                    {i > 0 && (i === uses.length - 1 ? " and " : ", ")}
                    <AutomationName use={u} live={live} />
                </>
            ))}
        </>
    );
}

/**
 * The other automations that use the device (not its c4_device automation), each with what it does with it: Studio
 * edits only the c4_device automation, so a hold, a tap or an LED handled elsewhere would otherwise not show.
 */
export function OtherAutomations({uses, labels, live}: {uses: readonly OtherUse[]; labels: readonly string[]; live: boolean}) {
    if (uses.length === 0) return null;
    return (
        <div class="other-automations t-small">
            <p>
                <Icon name="link" size={14} class="inline-icon" />{" "}
                {uses.length === 1 ? "Another automation uses it too:" : `${uses.length} other automations use it too:`}
            </p>
            <ul>
                {uses.map((u) => (
                    <li>
                        <AutomationName use={u} live={live} /> <span class="muted">· {useSummary(u, labels)}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** What a move leaves as it is, by automation, and what to do instead. */
export function LeftList({left}: {left: readonly {automation: string; what: string}[]}) {
    return (
        <ul class="move-list left">
            {left.map((l) => (
                <li key={l.automation + l.what}>
                    <strong>{l.automation}:</strong> {l.what}
                </li>
            ))}
        </ul>
    );
}
