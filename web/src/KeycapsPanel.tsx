// A KC120277's or KD120's keycaps: what Zigbee2MQTT says is fitted, a picker of the kit's 37 layouts drawn small, and a check
// that asks for each button to be pressed. Setting a layout writes the keypad's button_layout (and numbers its buttons
// by keycap) through Zigbee2MQTT, after a dialog that says the button numbers change.
import {createPortal} from "preact/compat";
import {useEffect, useState} from "preact/hooks";
import {ALL_LAYOUTS, capsOf, layoutText} from "../../src/model/keycaps";
import type {Keycaps} from "../../src/server/inventory";
import {lastPress, loadAll, loadDevice, setKeycaps} from "./api";
import {Drawing} from "./Drawing";
import {confirmIt} from "./kit/dialog";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {Chip} from "./kit/ui";

const NUMBERING_WORDS = {pairs: "two positions a number (the default)", slots: "one number a position", fitted: "numbered by keycap, from the top"};

function describe(k: Keycaps): string {
    if (!k.caps) return k.layout ? `“${k.layout}” is not a layout the kit makes` : "not set in Zigbee2MQTT";
    const words = k.caps.map((c) => (c.split ? "split" : ["single", "double", "triple"][c.height - 1]));
    const counts = new Map<string, number>();
    for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
    return [...counts].map(([w, n]) => (w === "split" ? "a split pair" : `${n} ${w}`)).join(", ");
}

/** The picker: every layout as a small keypad, over the page (in document.body: a card can trap a fixed sheet). */
function Picker({current, onPick, onClose}: {current: string | null; onPick: (layout: string) => void; onClose: () => void}) {
    useEffect(() => {
        const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    }, []);
    return createPortal(
        // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it (above); a click on the backdrop is a convenience
        // biome-ignore lint/a11y/noStaticElementInteractions: the backdrop, not a control
        <div class="palette-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <section class="dialog sheet" aria-label="Keycap layouts">
                <div class="card-head">
                    <h2>Which keycaps are fitted?</h2>
                    <button type="button" class="icon-btn" aria-label="Close" onClick={onClose}>
                        <Icon name="x" size={18} />
                    </button>
                </div>
                <p class="small muted">The 37 layouts of the keypad's button kit. Pick the one on the wall: the keypad can't report it.</p>
                <div class="layouts">
                    {ALL_LAYOUTS.map((positions) => {
                        const text = layoutText(positions);
                        const caps = capsOf(positions, "fitted") ?? [];
                        return (
                            <button type="button" class={`layout${text === current ? " current" : ""}`} title={text} onClick={() => onPick(text)}>
                                <Drawing model="C4-KC120277" buttons={[]} caps={caps} night={false} backlight={null} mini />
                                <small class="t-small">{caps.length} buttons</small>
                            </button>
                        );
                    })}
                </div>
            </section>
        </div>,
        document.body,
    );
}

/** The check: press each button on the wall; each cap is ticked as its press arrives. */
function Check({id, keycaps, onDone}: {id: string; keycaps: Keycaps; onDone: () => void}) {
    const [heard, setHeard] = useState<number[]>([]);
    const press = lastPress.value;
    useEffect(() => {
        if (press && press.device === id && !heard.includes(press.button)) setHeard([...heard, press.button]);
    }, [press?.at]);
    const numbers = [...new Set((keycaps.caps ?? []).map((c) => c.button))].sort((a, b) => a - b);
    const done = numbers.every((n) => heard.includes(n));
    return (
        <div class="keycap-check" aria-live="polite">
            <b>{done ? "Every button answered." : "Press each button on the keypad, once."}</b>
            <div class="chips">
                {numbers.map((n) => (
                    <Chip tone={heard.includes(n) ? "ok" : "muted"} icon={heard.includes(n) ? "check" : undefined}>
                        Button {n}
                    </Chip>
                ))}
            </div>
            {heard.some((n) => !numbers.includes(n)) && <p class="small bad-text">A press came from a button this layout doesn't have: check the keycaps.</p>}
            <button type="button" class="btn small" onClick={onDone}>
                {done ? "Done" : "Stop checking"}
            </button>
        </div>
    );
}

export function KeycapsPanel({id, keycaps, configured}: {id: string; keycaps: Keycaps; configured: boolean}) {
    const [picking, setPicking] = useState(false);
    const [checking, setChecking] = useState(false);
    const pick = async (layout: string) => {
        setPicking(false);
        if (layout === keycaps.layout && keycaps.numbering === "fitted") return;
        const ok = await confirmIt({
            title: "Set this keypad's keycaps?",
            body:
                `This writes button_layout “${layout}” into Zigbee2MQTT for this keypad, and numbers its buttons by keycap from the top.` +
                (configured ? " Button numbers can change: what this automation calls Button 3 may become another key. Check each button after." : ""),
            confirm: "Set keycaps",
            danger: configured,
        });
        if (!ok) return;
        const r = await setKeycaps(id, layout);
        if (!r.ok) {
            toast(r.error, "error");
            return;
        }
        toast("Keycaps set in Zigbee2MQTT", "ok");
        await loadDevice(id);
        loadAll();
        setChecking(true);
    };
    return (
        <div class="keycaps">
            <div class="keycaps-row">
                <span class="small">
                    <b>Keycaps:</b> {describe(keycaps)}
                    {keycaps.caps && <span class="muted"> · {NUMBERING_WORDS[keycaps.numbering]}</span>}
                </span>
                <span class="toolbar">
                    {keycaps.caps && !checking && (
                        <button type="button" class="btn small" onClick={() => setChecking(true)}>
                            Check buttons
                        </button>
                    )}
                    <button type="button" class="btn small" onClick={() => setPicking(true)} disabled={!keycaps.base}>
                        {keycaps.caps ? "Change" : "Set keycaps"}
                    </button>
                </span>
            </div>
            {!keycaps.base && <p class="small muted">Zigbee2MQTT's options aren't readable here (Home Assistant's MQTT integration is needed).</p>}
            {keycaps.shared.length > 0 && (
                <p class="small warn-text">
                    Buttons {keycaps.shared.join(", ")} share a number under “pairs” numbering, so c4_device can't tell them apart. Setting the keycaps numbers
                    them by keycap.
                </p>
            )}
            {keycaps.beyond.length > 0 && <p class="small warn-text">Button {keycaps.beyond.join(", ")} is past 6: c4_device has no inputs for it.</p>}
            {checking && keycaps.caps && <Check id={id} keycaps={keycaps} onDone={() => setChecking(false)} />}
            {picking && <Picker current={keycaps.layout} onPick={pick} onClose={() => setPicking(false)} />}
        </div>
    );
}
