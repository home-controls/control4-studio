// An SR250 or SR260 remote, drawn: its screen at the top showing what c4_remote puts on it (the room on line 1, the
// app on line 2, an SR260's text colour), then its keys row by row as its profile lays them out (src/model/profiles.ts).
// Each key and the screen are clickable; a key pressed on the remote flashes (Find). At night the remote goes dark
// and only the screen shows. `mini` draws a small picture for the device list: nothing in it is clickable.
//
// The layout is the profile's rows, evenly spaced; the shapes are simple (pills, a round OK, tinted colour keys),
// not a copy of the remote's moulding.
import {useRef} from "preact/hooks";
import type {RemoteKey, RemoteProfile} from "../../src/model/profiles";
import type {ScreenLook} from "../../src/model/screen-preview";

interface Props {
    profile: RemoteProfile;
    screen: ScreenLook;
    /** The key selected (c4_remote's name for it), or "screen". */
    selected?: string | null;
    onSelect?: (key: string) => void;
    night?: boolean;
    /** A small picture (the device list): no clicks, no labels. */
    mini?: boolean;
    /** A key just pressed on the remote, by c4_remote's name: it flashes (`at` restarts the flash for each press). */
    flash?: {key: string; at: number} | null;
    /** What each key does, in a few words, for its tooltip. */
    titles?: Readonly<Record<string, string>>;
    /** Keys that do nothing: drawn quieter. */
    idle?: ReadonlySet<string>;
}

const W = 200;
const X0 = 34;
const X1 = 166;
const TOP = 100;
const ROW = 25;
const KEY_H = 17;
const GAP = 6;
/** The SR250's screen text colour, which can't be set (an SR260's is c4_remote's). */
const SR250_TEXT = "#bfe3ff";
const COLOUR_KEYS: Record<string, string> = {red: "#d64541", green: "#3fa34d", yellow: "#e8b923", blue: "#2f7fd8"};
/** What a key shows when its name won't fit on it: the arrows and the transport keys as their symbols. */
const FACE: Record<string, string> = {
    room_off: "Off",
    control4: "C4",
    page_up: "Pg ▲",
    page_down: "Pg ▼",
    up: "▲",
    down: "▼",
    left: "◀",
    right: "▶",
    rewind: "◀◀",
    fast_forward: "▶▶",
    skip_back: "|◀",
    skip_forward: "▶|",
    play: "▶",
    pause: "❚❚",
    stop: "■",
    record: "●",
};
/** Roughly how wide a label's letter is, so a long one is squeezed to fit its key. */
const LETTER = 3.7;

/** A key's outline: a pill, or for OK a circle in its place. */
function shapeOf(k: RemoteKey, x: number, y: number, w: number): {x: number; y: number; w: number; h: number; rx: number} {
    if (k.key === "select") {
        const d = KEY_H + 6;
        return {x: x + (w - d) / 2, y: y - 3, w: d, h: d, rx: d / 2};
    }
    return {x, y, w, h: KEY_H, rx: KEY_H / 2};
}

/** A key's face: its name or symbol, squeezed when it is wider than the key. */
function KeyFace({text, x, y, room, record}: {text: string; x: number; y: number; room: number; record?: boolean}) {
    const squeeze = text.length * LETTER > room;
    return (
        <text x={x} y={y} class={`key-label${record ? " record" : ""}`} {...(squeeze ? {textLength: room, lengthAdjust: "spacingAndGlyphs"} : {})}>
            {text}
        </text>
    );
}

export function RemoteDrawing(p: Props) {
    const svg = useRef<SVGSVGElement>(null);
    const rows = p.profile.rows;
    const H = TOP + rows.length * ROW + 26;
    const order = ["screen", ...rows.flat().map((k) => k.key)];
    const onKeyDown = (e: KeyboardEvent) => {
        if (!p.onSelect || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const cur = Math.max(0, order.indexOf(p.selected ?? "screen"));
        const next =
            e.key === "Home"
                ? 0
                : e.key === "End"
                  ? order.length - 1
                  : e.key === "ArrowUp" || e.key === "ArrowLeft"
                    ? Math.max(0, cur - 1)
                    : Math.min(order.length - 1, cur + 1);
        p.onSelect(order[next]);
        requestAnimationFrame(() => svg.current?.querySelector<SVGGElement>(`[data-key="${order[next]}"]`)?.focus());
    };
    const textColour = p.screen.colour?.shown ?? SR250_TEXT;
    /** A clickable part: the screen or a key. */
    const hit = (key: string, label: string, shape: {x: number; y: number; w: number; h: number; rx: number}, children: preact.ComponentChildren) => {
        const flash = p.flash?.key === key;
        const marks = `${p.selected === key ? " selected" : ""}${flash ? " flash" : ""}${p.idle?.has(key) ? " idle" : ""}`;
        const title = [label, p.titles?.[key]].filter(Boolean).join(": ");
        if (!p.onSelect || p.mini)
            return (
                <g class={`hit${marks}`} key={flash ? `${key}-${p.flash?.at}` : key}>
                    {children}
                </g>
            );
        const select = p.onSelect;
        return (
            // biome-ignore lint/a11y/useSemanticElements: an SVG shape can't be a <button>; role, tabIndex and keys make it one
            <g
                key={flash ? `${key}-${p.flash?.at}` : key}
                class={`hit${marks}`}
                role="button"
                tabIndex={p.selected === key ? 0 : -1}
                data-key={key}
                aria-label={title}
                aria-pressed={p.selected === key}
                onClick={() => select(key)}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        select(key);
                    }
                }}
            >
                <title>{title}</title>
                {children}
                <rect x={shape.x - 2} y={shape.y - 2} width={shape.w + 4} height={shape.h + 4} rx={shape.rx + 2} class="hit-area" />
            </g>
        );
    };
    const screen = {x: 36, y: 34, w: W - 72, h: 48, rx: 6};
    return (
        <svg
            ref={svg}
            class={`drawing remote ${p.night ? "night" : "day"}${p.mini ? " mini" : ""}`}
            viewBox={`0 0 ${W} ${H}`}
            role={p.mini ? "img" : "group"}
            aria-label={p.mini ? `${p.profile.name}: ${p.screen.line1}` : "The remote's keys: arrow keys move between them"}
            onKeyDown={onKeyDown}
        >
            <rect x={20} y={14} width={W - 40} height={H - 28} rx={30} class="remote-body" filter={p.mini ? undefined : "url(#c4s-drop)"} />
            {hit(
                "screen",
                "Screen",
                screen,
                <g>
                    <rect {...screen} class="remote-screen" />
                    {!p.mini && (
                        <g class="screen-text" style={{fill: textColour}}>
                            <text x={W / 2} y={screen.y + 20} class="screen-line1">
                                {p.screen.line1}
                            </text>
                            <text x={W / 2} y={screen.y + 37} class="screen-line2">
                                {p.screen.line2 ?? ""}
                            </text>
                        </g>
                    )}
                    {p.mini && (
                        <g style={{fill: textColour}}>
                            <rect x={screen.x + 22} y={screen.y + 14} width={screen.w - 44} height={6} rx={3} class="screen-bar" />
                            {p.screen.line2 ? <rect x={screen.x + 34} y={screen.y + 28} width={screen.w - 68} height={5} rx={2.5} class="screen-bar" /> : null}
                        </g>
                    )}
                </g>,
            )}
            {rows.map((row, r) => {
                const y = TOP + r * ROW;
                const w = (X1 - X0 - GAP * (row.length - 1)) / row.length;
                return row.map((k, i) => {
                    const x = X0 + i * (w + GAP);
                    const s = shapeOf(k, x, y, w);
                    const tint = COLOUR_KEYS[k.key];
                    return hit(
                        k.key,
                        k.label,
                        s,
                        <g>
                            <rect
                                x={s.x}
                                y={s.y}
                                width={s.w}
                                height={s.h}
                                rx={s.rx}
                                class={`remote-key${tint ? " tinted" : ""}${k.key === "room_off" ? " room-off" : ""}`}
                                style={tint ? {fill: tint} : undefined}
                            />
                            {!p.mini && !tint && (
                                <KeyFace text={FACE[k.key] ?? k.label} x={s.x + s.w / 2} y={s.y + s.h / 2 + 2.4} room={s.w - 5} record={k.key === "record"} />
                            )}
                        </g>,
                    );
                });
            })}
        </svg>
    );
}
