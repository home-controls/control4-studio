// A Control4 device drawn as it sits on the wall, from photos of each model (drawn here, not copied): the keys,
// paddle or receptacles in their real shapes, and every LED spot where the hardware has it, lit in the colour and
// brightness it shows. Each button is clickable. At night the room goes dark (style.css): only the LEDs and a
// KC120277's backlit engraving stay visible. An LED alert that is showing is drawn on its LEDs, with its effect.
//
// LEDs fade between colours, the room fades into night, a key moves under a click and an alert's effect plays
// (style.css; none of it with prefers-reduced-motion). `mini` draws a small picture for the device list: nothing in it
// is clickable.
//
// The plastic is drawn in the device's finish (White unless one is set in Studio), and a keycap's engraving is the
// text set in Studio, else what the button does, wrapped onto two lines when it needs them.
import type {ComponentChildren} from "preact";
import {useRef} from "preact/hooks";
import {DEFAULT_FINISH, FINISHES, finishOf, wrapEngraving} from "../../src/model/appearance";
import type {Cap} from "../../src/model/keycaps";
import type {DrawnButton} from "../../src/model/preview";
import {HAS_KEYCAPS, ledHex} from "../../src/model/profiles";

export type {DrawnButton};

interface Props {
    model: string;
    buttons: DrawnButton[];
    selected?: number;
    onSelect?: (n: number) => void;
    night: boolean;
    /** Backlit engraving (0-100), for a model that has it; null for none. */
    backlight: number | null;
    /** A small picture (the device list): no clicks, no focus. */
    mini?: boolean;
    /** A KC120277's or KD120's keycaps, when its layout is known: drawn instead of one key per button. */
    caps?: Cap[] | null;
    /** A button just pressed on the wall: its key flashes (`at` restarts the flash for each press). */
    flash?: {button: number; at: number} | null;
    /** The device's finish (FINISHES); White when none is set. */
    finish?: string | null;
    /** A button pointed at elsewhere on the page (the button list): its key is marked. */
    highlight?: number | null;
}

/** A finish's name as it goes in an element id. */
const finishId = (name: string) => name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();

/**
 * The gradients and filters every drawing uses, drawn once in the page: the device list shows dozens of drawings, and
 * an id may be in a page only once.
 */
export function DrawingDefs() {
    return (
        <svg width="0" height="0" aria-hidden="true" style={{position: "absolute"}}>
            <defs>
                {Object.entries(FINISHES).map(([name, f]) => {
                    const id = finishId(name);
                    return (
                        <g key={id}>
                            <linearGradient id={`c4s-plate-${id}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0" stop-color={f.plate[0]} />
                                <stop offset="1" stop-color={f.plate[1]} />
                            </linearGradient>
                            <linearGradient id={`c4s-cap-${id}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0" stop-color={f.cap[0]} />
                                <stop offset="0.85" stop-color={f.cap[1]} />
                                <stop offset="1" stop-color={f.cap[2]} />
                            </linearGradient>
                            <linearGradient id={`c4s-paddle-${id}`} x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0" stop-color={f.cap[1]} />
                                <stop offset="0.5" stop-color={f.cap[0]} />
                                <stop offset="1" stop-color={f.cap[1]} />
                            </linearGradient>
                        </g>
                    );
                })}
                <filter id="c4s-halo" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="2" />
                </filter>
                <filter id="c4s-drop" x="-10%" y="-10%" width="120%" height="125%">
                    <feDropShadow dx="0" dy="3" stdDeviation="4" flood-opacity="0.18" />
                </filter>
            </defs>
        </svg>
    );
}

const W = 240;
const H = 380;
/** The Decora opening in the wall plate. */
const OPEN = {x: 62, y: 66, w: 116, h: 248};

type Spot = {x: number; y: number; w: number; h: number; led: DrawnButton["led"]; title: string};

/**
 * An LED spot: a recessed slit, and over it its colour with a glow that grows with brightness. The lit layers are
 * always drawn, at no opacity while it is off, so a change of colour or state fades (style.css) instead of jumping.
 * An LED alert's effect plays on the lit layers (style.css, `fx-`): a step every `--fx-step`, this LED the
 * `--fx-i`th of the `--fx-n` the alert shows on. A rainbow starts from red and turns through the colours.
 */
function LedSpot({x, y, w, h, led, title}: Spot) {
    const fx = led?.alert && /^[a-z]+$/.test(led.alert.effect) ? led.alert : undefined;
    const lit = !!led && led.colour !== "Off" && led.brightness > 0;
    const hex = fx?.effect === "rainbow" ? "#ff0000" : led && led.colour !== "Off" ? ledHex(led.colour) : undefined;
    const k = led ? Math.min(1, led.brightness / 100) : 0;
    const r = Math.min(w, h) / 2;
    const steps = fx ? {"--fx-step": `${Math.max(50, fx.speed)}ms`, "--fx-i": fx.index, "--fx-n": Math.max(1, fx.of)} : undefined;
    return (
        <g class={`led${lit ? " lit" : ""}${fx ? ` alert fx-${fx.effect}` : ""}`} style={steps} pointer-events="none">
            <title>{led?.alert ? `${title}: ${led.alert.name} (LED alert)` : led?.fault ? `${title}: the Fault colour` : title}</title>
            <rect x={x - 0.6} y={y - 0.6} width={w + 1.2} height={h + 1.2} rx={r + 0.6} class="led-well" />
            <rect x={x} y={y} width={w} height={h} rx={r} class="led-unlit" />
            <g class="led-glow">
                <rect
                    x={x - 2.5}
                    y={y - 2.5}
                    width={w + 5}
                    height={h + 5}
                    rx={r + 2.5}
                    class="led-halo"
                    style={{fill: hex, opacity: lit ? 0.15 + 0.35 * k : 0}}
                    filter="url(#c4s-halo)"
                />
                <rect x={x} y={y} width={w} height={h} rx={r} class="led-core" style={{fill: hex, opacity: lit ? 0.55 + 0.45 * k : 0}} />
                <rect
                    x={x + w * 0.2}
                    y={y + h * 0.2}
                    width={w * 0.6}
                    height={h * 0.6}
                    rx={r * 0.6}
                    class="led-shine"
                    style={{opacity: lit ? 0.25 + 0.45 * k : 0}}
                />
            </g>
        </g>
    );
}

/** A clickable area for one button, with the selected and problem outlines. */
function Hit({
    b,
    x,
    y,
    w,
    h,
    rx,
    selected,
    onSelect,
    children,
    flash,
    highlight,
}: {
    b: DrawnButton;
    x: number;
    y: number;
    w: number;
    h: number;
    rx: number;
    selected: boolean;
    onSelect?: (n: number) => void;
    children?: ComponentChildren;
    flash?: boolean;
    highlight?: boolean;
}) {
    const marks = `${b.problem ? " problem" : ""}${flash ? " flash" : ""}${highlight ? " pointed" : ""}`;
    const title = [b.caption && b.caption !== b.label ? `${b.label}: ${b.caption}` : b.label, b.does, b.load ? `Now: ${b.load.text}` : ""]
        .filter(Boolean)
        .join("\n");
    if (!onSelect)
        return (
            <g class={`hit${marks}`}>
                {children}
                <rect x={x} y={y} width={w} height={h} rx={rx} class="hit-area" />
            </g>
        );
    return (
        // biome-ignore lint/a11y/useSemanticElements: an SVG shape can't be a <button>; role, tabIndex and keys make it one
        <g
            class={`hit${selected ? " selected" : ""}${marks}`}
            role="button"
            tabIndex={selected ? 0 : -1}
            data-button={b.number}
            aria-label={title.replace(/\n/g, ". ")}
            aria-pressed={selected}
            onClick={() => onSelect(b.number)}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(b.number);
                }
            }}
        >
            <title>{title}</title>
            {children}
            <rect x={x} y={y} width={w} height={h} rx={rx} class="hit-area" />
        </g>
    );
}

/** A keycap: a soft face, a light top edge and a darker lip. Its engraving is drawn apart (Parts.engravings). */
function Keycap({x, y, w, h}: {x: number; y: number; w: number; h: number}) {
    return (
        <g>
            <rect x={x} y={y} width={w} height={h} rx={3} style={{fill: "var(--c4-cap-fill)"}} class="cap" />
            <rect x={x + 1} y={y + 0.8} width={w - 2} height={1.4} rx={0.7} class="cap-edge" />
            <rect x={x + 1} y={y + h - 3.2} width={w - 2} height={2.4} rx={1} class="cap-lip" />
        </g>
    );
}

/** A key's engraving: its text in lines that fit the key, centred on it. */
type Engraving = {x: number; y: number; lines: string[]; small?: boolean};
/** Roughly how wide an engraved letter is with its spacing, and the line height, at the normal and small sizes. */
const LETTER = {normal: 6.1, small: 5.4};
const LINE = {normal: 10, small: 9};
function engraving(x: number, y: number, w: number, h: number, caption: string, small?: boolean): Engraving {
    const size = small ? "small" : "normal";
    const perLine = Math.max(3, Math.floor((w - 8) / LETTER[size]));
    const maxLines = h >= 2 * LINE[size] + 6 ? 2 : 1;
    const lines = wrapEngraving(caption, perLine, maxLines);
    // the block of lines centred on the key; 3.5 lowers a capital's baseline to the key's middle
    const top = y + h / 2 + 3.5 - ((lines.length - 1) * LINE[size]) / 2;
    return {x: x + w / 2, y: top, lines, small};
}

/** The parts of one drawing: what sits under the night shade, the engravings, and the LED spots above it. */
type Parts = {body: ComponentChildren[]; spots: Spot[]; engravings: Engraving[]};

/** KC120277, KD120 and the fan controller: full-width keys stacked in the opening, an LED slit (round dot on the fan) near each key's right end. */
function stackedKeys(p: Props, round: boolean): Parts {
    const body: ComponentChildren[] = [];
    const spots: Spot[] = [];
    const engravings: Engraving[] = [];
    const gap = 3;
    const strip = 12;
    const n = p.buttons.length;
    const kh = (OPEN.h - 8 - strip - gap * (n - 1)) / n;
    p.buttons.forEach((b, i) => {
        const x = OPEN.x + 4;
        const y = OPEN.y + 4 + i * (kh + gap);
        const w = OPEN.w - 8;
        body.push(
            <Hit
                key={flashKey(p, b.number)}
                b={b}
                x={x}
                y={y}
                w={w}
                h={kh}
                rx={3}
                selected={p.selected === b.number}
                onSelect={p.onSelect}
                flash={p.flash?.button === b.number}
                highlight={p.highlight === b.number}
            >
                <Keycap x={x} y={y} w={w} h={kh} />
            </Hit>,
        );
        engravings.push(engraving(x, y, w - 10, kh, b.caption));
        spots.push(
            round
                ? {x: x + w - 10, y: y + kh / 2 - 2, w: 4, h: 4, led: b.led, title: `${b.label} LED`}
                : {x: x + w - 9, y: y + kh / 2 - 5, w: 2.6, h: 10, led: b.led, title: `${b.label} LED`},
        );
    });
    // the strip under the keys, with its small window
    body.push(<rect x={OPEN.x + 4} y={OPEN.y + OPEN.h - strip - 2} width={OPEN.w - 8} height={strip - 2} rx={2} class="strip" />);
    body.push(<rect x={OPEN.x + OPEN.w / 2 - 5} y={OPEN.y + OPEN.h - strip + 1} width={10} height={4} rx={1} class="window" />);
    return {body, spots, engravings};
}

/** A key's React key: it changes with each press of its button, so the flash plays again. */
const flashKey = (p: Props, n: number) => (p.flash?.button === n ? `${n}-${p.flash.at}` : String(n));

/**
 * A KC120277 or KD120 with its keycaps known: each cap as tall as its layout makes it (1-3 of six units), the split pair side by
 * side in the bottom unit (no LEDs on its halves), an LED slit at the right of every other cap. Two caps with one
 * Button number (pairs numbering) both select it; a cap numbered above 6 has no c4_device inputs and can't be picked.
 */
function capKeys(p: Props, caps: Cap[]): Parts {
    const body: ComponentChildren[] = [];
    const spots: Spot[] = [];
    const engravings: Engraving[] = [];
    const gap = 3;
    const strip = 12;
    const unit = (OPEN.h - 8 - strip - gap * 5) / 6;
    for (const c of caps) {
        const known = p.buttons.find((b) => b.number === c.button);
        const b: DrawnButton = known ?? {number: c.button, label: `Button ${c.button}`, caption: "", led: null, problem: false};
        const full = OPEN.w - 8;
        const w = c.split ? (full - gap) / 2 : full;
        const x = OPEN.x + 4 + (c.split === "right" ? w + gap : 0);
        const y = OPEN.y + 4 + (c.row - 1) * (unit + gap);
        const h = c.height * unit + (c.height - 1) * gap;
        body.push(
            <Hit
                key={`${c.position}-${flashKey(p, c.button)}`}
                b={b}
                x={x}
                y={y}
                w={w}
                h={h}
                rx={3}
                selected={p.selected === c.button}
                onSelect={known ? p.onSelect : undefined}
                flash={p.flash?.button === c.button}
                highlight={p.highlight === c.button}
            >
                <Keycap x={x} y={y} w={w} h={h} />
            </Hit>,
        );
        engravings.push(engraving(x, y, w - (c.split ? 0 : 10), h, c.split ? (c.split === "left" ? "▼" : "▲") : b.caption, !!c.split));
        if (!c.split) spots.push({x: x + w - 9, y: y + h / 2 - 5, w: 2.6, h: 10, led: b.led, title: `${b.label} LED`});
    }
    body.push(<rect x={OPEN.x + 4} y={OPEN.y + OPEN.h - strip - 2} width={OPEN.w - 8} height={strip - 2} rx={2} class="strip" />);
    body.push(<rect x={OPEN.x + OPEN.w / 2 - 5} y={OPEN.y + OPEN.h - strip + 1} width={10} height={4} rx={1} class="window" />);
    return {body, spots, engravings};
}

/** KP2-Z / KP3-Z / KP6-Z: one column of wide keys, or two columns of square ones, an LED bar centred near each key's top. */
function gridKeys(p: Props, columns: number): Parts {
    const body: ComponentChildren[] = [];
    const spots: Spot[] = [];
    const engravings: Engraving[] = [];
    const gap = 4;
    const rows = Math.ceil(p.buttons.length / columns);
    const kw = (OPEN.w - 8 - gap * (columns - 1)) / columns;
    const kh = (OPEN.h - 8 - gap * (rows - 1)) / rows;
    p.buttons.forEach((b, i) => {
        const x = OPEN.x + 4 + (i % columns) * (kw + gap);
        const y = OPEN.y + 4 + Math.floor(i / columns) * (kh + gap);
        body.push(
            <Hit
                key={flashKey(p, b.number)}
                b={b}
                x={x}
                y={y}
                w={kw}
                h={kh}
                rx={3}
                selected={p.selected === b.number}
                onSelect={p.onSelect}
                flash={p.flash?.button === b.number}
                highlight={p.highlight === b.number}
            >
                <Keycap x={x} y={y} w={kw} h={kh} />
            </Hit>,
        );
        engravings.push(engraving(x, y + 4, kw, kh, b.caption, columns > 1));
        spots.push({x: x + kw / 2 - 8, y: y + 9, w: 16, h: 2.6, led: b.led, title: `${b.label} LED`});
    });
    return {body, spots, engravings};
}

/** A paddle: one rocker filling the opening, top half Button 1, bottom half Button 2. */
function paddle(p: Props, style: "dim" | "gen3"): Parts {
    const body: ComponentChildren[] = [];
    const spots: Spot[] = [];
    const strip = style === "gen3" ? 12 : 0;
    const x = OPEN.x + 4;
    const y = OPEN.y + 4;
    const w = OPEN.w - 8;
    const h = OPEN.h - 8 - strip;
    body.push(<rect x={x} y={y} width={w} height={h} rx={4} style={{fill: "var(--c4-paddle-fill)"}} class="cap" />);
    body.push(<rect x={x + 1.5} y={y + 1} width={w - 3} height={1.6} rx={0.8} class="cap-edge" />);
    body.push(<rect x={x + 1.5} y={y + h - 3.5} width={w - 3} height={2.6} rx={1} class="cap-lip" />);
    if (strip) {
        body.push(<rect x={x} y={y + h + 2} width={w} height={strip - 4} rx={2} class="strip" />);
        body.push(<rect x={x + w / 2 - 5} y={y + h + 4} width={10} height={4} rx={1} class="window" />);
    }
    p.buttons.slice(0, 2).forEach((b, i) => {
        const hy = y + (i * h) / 2;
        body.push(
            <Hit
                key={flashKey(p, b.number)}
                b={b}
                x={x}
                y={hy}
                w={w}
                h={h / 2}
                rx={4}
                selected={p.selected === b.number}
                onSelect={p.onSelect}
                flash={p.flash?.button === b.number}
                highlight={p.highlight === b.number}
            >
                <text x={x + w / 2} y={hy + h / 4 + 4} class="paddle-label">
                    {b.label.toUpperCase()}
                </text>
            </Hit>,
        );
        spots.push(
            style === "dim"
                ? {x: x + w / 2 - 8, y: i === 0 ? y + 12 : y + h - 15, w: 16, h: 2.6, led: b.led, title: `${b.label} LED`}
                : {x: x + w - 9, y: y + h * (i === 0 ? 0.27 : 0.73) - 3.5, w: 2.6, h: 7, led: b.led, title: `${b.label} LED`},
        );
    });
    return {body, spots, engravings: []};
}

/** One receptacle's face, centred on (cx, cy): its two blade slots and its ground hole. */
function Receptacle({cx, cy}: {cx: number; cy: number}) {
    return (
        <g>
            <rect x={cx - 26} y={cy - 38} width={52} height={70} rx={10} class="receptacle" />
            <rect x={cx - 13} y={cy - 22} width={5} height={17} rx={1.5} class="slot" />
            <rect x={cx + 8} y={cy - 22} width={5} height={20} rx={1.5} class="slot" />
            <path d={`M${cx - 6} ${cy + 20} v-6 a6 6 0 0 1 12 0 v6 z`} class="slot" />
        </g>
    );
}

/**
 * The in-wall receptacle (V-ROSW120), from the front: two receptacles in the Decora opening, one of them switched, and
 * between them its one button. It has no LEDs control4-z2m drives. The whole face is its Button 1.
 */
function receptacle(p: Props): Parts {
    const body: ComponentChildren[] = [];
    const b = p.buttons[0];
    if (!b) return {body, spots: [], engravings: []};
    const x = OPEN.x + 4;
    const y = OPEN.y + 4;
    const w = OPEN.w - 8;
    const h = OPEN.h - 8;
    const cx = x + w / 2;
    const mid = y + h / 2;
    body.push(
        <Hit
            key={flashKey(p, b.number)}
            b={b}
            x={x}
            y={y}
            w={w}
            h={h}
            rx={4}
            selected={p.selected === b.number}
            onSelect={p.onSelect}
            flash={p.flash?.button === b.number}
            highlight={p.highlight === b.number}
        >
            <rect x={x} y={y} width={w} height={h} rx={4} style={{fill: "var(--c4-cap-fill)"}} class="cap" />
            <Receptacle cx={cx} cy={y + 56} />
            <Receptacle cx={cx} cy={y + h - 48} />
            <rect x={cx - 16} y={mid - 7} width={32} height={14} rx={4} class="module-button" />
        </Hit>,
    );
    return {body, spots: [], engravings: []};
}

/** The plug-in outlet modules (LOZ-5S1-W, LOZ-5D1-W), from the front: two receptacles; two status LEDs and a button on the top face. */
function outlet(p: Props): Parts {
    const body: ComponentChildren[] = [];
    const spots: Spot[] = [];
    body.push(<rect x={28} y={52} width={W - 56} height={H - 96} rx={18} style={{fill: "var(--c4-plate-fill)"}} class="module" />);
    body.push(<rect x={28} y={52} width={W - 56} height={58} rx={18} class="module-top" />);
    body.push(<circle cx={W - 62} cy={81} r={7} class="module-button" />);
    p.buttons.slice(0, 2).forEach((b, i) => {
        const cx = 82 + i * 76;
        const cy = 210;
        body.push(
            <Hit
                key={flashKey(p, b.number)}
                b={b}
                x={cx - 32}
                y={cy - 46}
                w={64}
                h={110}
                rx={10}
                selected={p.selected === b.number}
                onSelect={p.onSelect}
                flash={p.flash?.button === b.number}
                highlight={p.highlight === b.number}
            >
                <Receptacle cx={cx} cy={cy} />
                <text x={cx} y={cy + 56} class="paddle-label">
                    {b.label.toUpperCase()}
                </text>
            </Hit>,
        );
        spots.push({x: 54 + i * 14, y: 78, w: 6, h: 6, led: b.led, title: `${b.label} status LED (the outlet's own)`});
    });
    return {body, spots, engravings: []};
}

function Engravings({list}: {list: Engraving[]}) {
    return (
        <g pointer-events="none">
            {list.map((e) => (
                <text x={e.x} y={e.y} class={`engraving${e.small ? " small" : ""}`}>
                    {e.lines.map((line, i) => (
                        <tspan x={e.x} dy={i === 0 ? 0 : LINE[e.small ? "small" : "normal"]}>
                            {line}
                        </tspan>
                    ))}
                </text>
            ))}
        </g>
    );
}

/** The device, `buttons` in Button order, `selected` marked. */
export function Drawing(p: Props) {
    const kind = p.model;
    const parts =
        kind === "LOZ-5S1-W" || kind === "LOZ-5D1-W"
            ? outlet(p)
            : kind === "C4-V-ROSW120"
              ? receptacle(p)
              : kind === "C4-DIM1-Z" || kind === "C4-FS1-Z"
                ? paddle(p, "dim")
                : kind === "C4-APD120" || kind === "C4-FPD120" || kind === "C4-SW120277"
                  ? paddle(p, "gen3")
                  : HAS_KEYCAPS.has(kind) && p.caps
                    ? capKeys(p, p.caps)
                    : kind === "C4-KP6-Z"
                      ? gridKeys(p, 2)
                      : kind === "C4-KP3-Z" || kind === "C4-KP2-Z"
                        ? gridKeys(p, 1)
                        : stackedKeys(p, kind === "C4-4SF120");
    const glowText = p.night && p.backlight !== null && p.backlight > 0;
    const svg = useRef<SVGSVGElement>(null);
    // arrow keys move between the buttons; the selected one is the only one in the tab order
    const onKeyDown = (e: KeyboardEvent) => {
        if (!p.onSelect || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const n = p.buttons.length;
        const cur = p.selected ?? 1;
        const next = e.key === "Home" ? 1 : e.key === "End" ? n : e.key === "ArrowUp" || e.key === "ArrowLeft" ? Math.max(1, cur - 1) : Math.min(n, cur + 1);
        p.onSelect(next);
        requestAnimationFrame(() => svg.current?.querySelector<SVGGElement>(`[data-button="${next}"]`)?.focus());
    };
    const summary = p.buttons.map((b) => (b.caption ? `${b.label}: ${b.caption}` : b.label)).join(", ");
    const finishName = p.finish && FINISHES[p.finish] ? p.finish : DEFAULT_FINISH;
    const f = finishOf(finishName);
    const fid = finishId(finishName);
    const look = {
        "--c4-plate-fill": `url(#c4s-plate-${fid})`,
        "--c4-cap-fill": `url(#c4s-cap-${fid})`,
        "--c4-paddle-fill": `url(#c4s-paddle-${fid})`,
        "--c4-line": f.line,
        "--c4-opening": f.opening,
        "--c4-ink": f.ink,
        "--c4-unlit": f.unlit,
        "--c4-face": f.cap[1],
        "--c4-face-top": f.cap[0],
        "--c4-shade": f.cap[2],
    };
    return (
        // biome-ignore lint/a11y/useSemanticElements: the drawing's buttons, grouped; an <svg> can't be a <fieldset>
        <svg
            ref={svg}
            class={`drawing ${p.night ? "night" : "day"}${p.mini ? " mini" : ""}${f.dark ? " dark" : ""}`}
            style={look}
            viewBox={`0 0 ${W} ${H}`}
            role={p.mini ? "img" : "group"}
            aria-label={p.mini ? summary : "The device's buttons: arrow keys move between them"}
            onKeyDown={onKeyDown}
        >
            {kind !== "LOZ-5S1-W" && kind !== "LOZ-5D1-W" && (
                <g filter={p.mini ? undefined : "url(#c4s-drop)"}>
                    <rect x={16} y={14} width={W - 32} height={H - 28} rx={14} style={{fill: "var(--c4-plate-fill)"}} class="plate" />
                    <rect x={OPEN.x - 1.5} y={OPEN.y - 1.5} width={OPEN.w + 3} height={OPEN.h + 3} rx={6} class="opening" />
                </g>
            )}
            {parts.body}
            {!glowText && <Engravings list={parts.engravings} />}
            {glowText && (
                <g class="backlight" opacity={0.3 + 0.7 * Math.min(1, (p.backlight ?? 0) / 100)}>
                    <Engravings list={parts.engravings} />
                </g>
            )}
            {parts.spots.map((s) => (
                <LedSpot {...s} />
            ))}
        </svg>
    );
}
