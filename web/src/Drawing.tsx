// A Control4 device drawn as it sits on the wall, from photos of each model (drawn here, not copied): the keys,
// paddle or receptacles in their real shapes, and every LED spot where the hardware has it, lit in the colour and
// brightness it shows. Each button is clickable. At night the room goes dark (style.css): only the LEDs and a
// KC120277's backlit engraving stay visible.
import type {ComponentChildren} from "preact";
import {PALETTE} from "../../src/model/profiles";

/** One button as drawn. */
export interface DrawnButton {
    number: number;
    label: string;
    /** Text engraved on the key: what it does, in a word or two. */
    caption: string;
    /** What its LED shows, or null when c4_device doesn't drive it (the spot is drawn unlit). */
    led: {colour: string; brightness: number} | null;
    problem: boolean;
}

interface Props {
    model: string;
    buttons: DrawnButton[];
    selected: number;
    onSelect: (n: number) => void;
    night: boolean;
    /** Backlit engraving (0-100), for a model that has it; null for none. */
    backlight: number | null;
}

const W = 240;
const H = 380;
/** The Decora opening in the wall plate. */
const OPEN = {x: 62, y: 66, w: 116, h: 248};

type Spot = {x: number; y: number; w: number; h: number; led: DrawnButton["led"]; title: string};

/** An LED spot: a recessed slit, and when lit, its colour with a glow that grows with brightness. */
function LedSpot({x, y, w, h, led, title}: Spot) {
    const lit = !!led && led.colour !== "Off" && led.brightness > 0;
    const hex = led ? (PALETTE[led.colour] ?? "#000") : "#000";
    const k = led ? Math.min(1, led.brightness / 100) : 0;
    const r = Math.min(w, h) / 2;
    return (
        <g class="led" pointer-events="none">
            <title>{title}</title>
            <rect x={x - 0.6} y={y - 0.6} width={w + 1.2} height={h + 1.2} rx={r + 0.6} class="led-well" />
            {lit ? (
                <>
                    <rect x={x - 2.5} y={y - 2.5} width={w + 5} height={h + 5} rx={r + 2.5} fill={hex} opacity={0.15 + 0.35 * k} filter="url(#halo)" />
                    <rect x={x} y={y} width={w} height={h} rx={r} fill={hex} opacity={0.55 + 0.45 * k} />
                    <rect x={x + w * 0.2} y={y + h * 0.2} width={w * 0.6} height={h * 0.6} rx={r * 0.6} fill="#fff" opacity={0.25 + 0.45 * k} />
                </>
            ) : (
                <rect x={x} y={y} width={w} height={h} rx={r} class="led-unlit" />
            )}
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
}: {
    b: DrawnButton;
    x: number;
    y: number;
    w: number;
    h: number;
    rx: number;
    selected: boolean;
    onSelect: (n: number) => void;
    children?: ComponentChildren;
}) {
    return (
        // biome-ignore lint/a11y/useSemanticElements: an SVG shape can't be a <button>; role, tabIndex and keys make it one
        <g
            class={`hit${selected ? " selected" : ""}${b.problem ? " problem" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={b.caption ? `${b.label}: ${b.caption}` : b.label}
            aria-pressed={selected}
            onClick={() => onSelect(b.number)}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(b.number);
                }
            }}
        >
            <title>{b.caption ? `${b.label}: ${b.caption}` : b.label}</title>
            {children}
            <rect x={x} y={y} width={w} height={h} rx={rx} class="hit-area" />
        </g>
    );
}

/** A keycap: a soft face, a light top edge and a darker lip. Its engraving is drawn apart (Parts.engravings). */
function Keycap({x, y, w, h}: {x: number; y: number; w: number; h: number}) {
    return (
        <g>
            <rect x={x} y={y} width={w} height={h} rx={3} fill="url(#cap)" class="cap" />
            <rect x={x + 1} y={y + 0.8} width={w - 2} height={1.4} rx={0.7} class="cap-edge" />
            <rect x={x + 1} y={y + h - 3.2} width={w - 2} height={2.4} rx={1} class="cap-lip" />
        </g>
    );
}

/** A key's engraving: what the button does, shortened to fit. */
type Engraving = {x: number; y: number; text: string; small?: boolean};
const engraving = (x: number, y: number, w: number, h: number, caption: string, small?: boolean): Engraving => ({
    x: x + w / 2,
    y: y + h / 2 + 3.5,
    text: (caption.length > (small ? 9 : 15) ? `${caption.slice(0, small ? 8 : 14)}…` : caption).toUpperCase(),
    small,
});

/** The parts of one drawing: what sits under the night shade, the engravings, and the LED spots above it. */
type Parts = {body: ComponentChildren[]; spots: Spot[]; engravings: Engraving[]};

/** KC120277 and the fan controller: full-width keys stacked in the opening, an LED slit (round dot on the fan) near each key's right end. */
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
            <Hit key={b.number} b={b} x={x} y={y} w={w} h={kh} rx={3} selected={p.selected === b.number} onSelect={p.onSelect}>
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

/** KP3-Z / KP6-Z: one column of wide keys, or two columns of square ones, an LED bar centred near each key's top. */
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
            <Hit key={b.number} b={b} x={x} y={y} w={kw} h={kh} rx={3} selected={p.selected === b.number} onSelect={p.onSelect}>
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
    body.push(<rect x={x} y={y} width={w} height={h} rx={4} fill="url(#paddle)" class="cap" />);
    body.push(<rect x={x + 1.5} y={y + 1} width={w - 3} height={1.6} rx={0.8} class="cap-edge" />);
    body.push(<rect x={x + 1.5} y={y + h - 3.5} width={w - 3} height={2.6} rx={1} class="cap-lip" />);
    if (strip) {
        body.push(<rect x={x} y={y + h + 2} width={w} height={strip - 4} rx={2} class="strip" />);
        body.push(<rect x={x + w / 2 - 5} y={y + h + 4} width={10} height={4} rx={1} class="window" />);
    }
    p.buttons.slice(0, 2).forEach((b, i) => {
        const hy = y + (i * h) / 2;
        body.push(
            <Hit key={b.number} b={b} x={x} y={hy} w={w} h={h / 2} rx={4} selected={p.selected === b.number} onSelect={p.onSelect}>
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

/** The plug-in outlet module, from the front: two receptacles; its two status LEDs and button on the top face. */
function outlet(p: Props): Parts {
    const body: ComponentChildren[] = [];
    const spots: Spot[] = [];
    body.push(<rect x={28} y={52} width={W - 56} height={H - 96} rx={18} fill="url(#plate)" class="module" />);
    body.push(<rect x={28} y={52} width={W - 56} height={58} rx={18} class="module-top" />);
    body.push(<circle cx={W - 62} cy={81} r={7} class="module-button" />);
    p.buttons.slice(0, 2).forEach((b, i) => {
        const cx = 82 + i * 76;
        const cy = 210;
        body.push(
            <Hit key={b.number} b={b} x={cx - 32} y={cy - 46} w={64} h={110} rx={10} selected={p.selected === b.number} onSelect={p.onSelect}>
                <rect x={cx - 26} y={cy - 38} width={52} height={70} rx={10} class="receptacle" />
                <rect x={cx - 13} y={cy - 22} width={5} height={17} rx={1.5} class="slot" />
                <rect x={cx + 8} y={cy - 22} width={5} height={20} rx={1.5} class="slot" />
                <path d={`M${cx - 6} ${cy + 20} v-6 a6 6 0 0 1 12 0 v6 z`} class="slot" />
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
                    {e.text}
                </text>
            ))}
        </g>
    );
}

/** The device, `buttons` in Button order, `selected` marked. */
export function Drawing(p: Props) {
    const kind = p.model;
    const parts =
        kind === "LOZ-5S1-W"
            ? outlet(p)
            : kind === "C4-DIM1-Z" || kind === "C4-FS1-Z"
              ? paddle(p, "dim")
              : kind === "C4-APD120" || kind === "C4-SW120277"
                ? paddle(p, "gen3")
                : kind === "C4-KP6-Z"
                  ? gridKeys(p, 2)
                  : kind === "C4-KP3-Z"
                    ? gridKeys(p, 1)
                    : stackedKeys(p, kind === "C4-4SF120");
    const glowText = p.night && p.backlight !== null && p.backlight > 0;
    return (
        // biome-ignore lint/a11y/useSemanticElements: the drawing's buttons, grouped; an <svg> can't be a <fieldset>
        <svg class={`drawing ${p.night ? "night" : "day"}`} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="The device's buttons">
            <defs>
                <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" class="plate-top" />
                    <stop offset="1" class="plate-bottom" />
                </linearGradient>
                <linearGradient id="cap" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" class="cap-top" />
                    <stop offset="0.85" class="cap-mid" />
                    <stop offset="1" class="cap-bottom" />
                </linearGradient>
                <linearGradient id="paddle" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" class="cap-mid" />
                    <stop offset="0.5" class="cap-top" />
                    <stop offset="1" class="cap-mid" />
                </linearGradient>
                <filter id="halo" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="2" />
                </filter>
                <filter id="drop" x="-10%" y="-10%" width="120%" height="125%">
                    <feDropShadow dx="0" dy="3" stdDeviation="4" flood-opacity="0.18" />
                </filter>
            </defs>
            {kind !== "LOZ-5S1-W" && (
                <g filter="url(#drop)">
                    <rect x={16} y={14} width={W - 32} height={H - 28} rx={14} fill="url(#plate)" class="plate" />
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
