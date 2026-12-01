// Copying a set-up from a device's page (src/model/copy-set-up.ts): "Copy to…" on a button's panel, for that button, and
// "Copy its set-up to…" in the page's header, for the whole device onto others of its model. Each opens a sheet in
// three steps: pick where it goes (the device's own other buttons, and other devices by room, drawn as the device list
// draws them, with their buttons as each device has them); read, for each device, what would come over and what
// wouldn't; then copy, and read what became of each.
//
// On the device itself a copy lands in the page's unsaved changes. On another device it is saved there at once, the way
// that device's own page saves it (the stale check, its earlier version kept), as "Use on every device" does: every
// device has its line, saved or not, and nothing is saved that the sheet didn't show first. A copy to other devices is
// made from what this device has saved, so the page asks for a save first. A device with no automation yet, or with
// unsaved changes of its own kept in this browser, is copied onto only when its question is ticked.
import type {ComponentChildren} from "preact";
import {createPortal} from "preact/compat";
import {useEffect, useState} from "preact/hooks";
import {type CopyOutcome, saveCopies} from "../../src/model/copy-save";
import {type Copied, type CopyPlace, changes, copyButton, copyDevice, placeOf} from "../../src/model/copy-set-up";
import type {DeviceConfig} from "../../src/model/device-config";
import {keptDraft} from "../../src/model/kept-draft";
import {listWords} from "../../src/model/other-automations";
import {catalogue, type DeviceDetail, type DeviceSummary, devices, type Loaded, loadAll, loadDevice, previews, saveDevice} from "./api";
import {draftKey} from "./DevicePage";
import {Drawing} from "./Drawing";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {Chip, readOnly, Search} from "./kit/ui";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What a destination is asked before it is copied onto: it has no automation yet, or unsaved changes of its own. */
type Ask = "new" | "draft";

const ASKS: Record<Ask, string> = {
    new: "It is not set up yet. Make its automation with this copy.",
    draft: "It has unsaved changes of its own in this browser. Save the copy there and drop them.",
};

/** One device a copy would land on, as the sheet shows it before anything is copied. */
interface Plan {
    id: string;
    name: string;
    area: string | null;
    /** This device: the copy lands in the page's unsaved changes. Any other: it is saved there. */
    here: boolean;
    /** What the copy would do; null when the device couldn't be read (`error` says why). */
    copied: Copied | null;
    error?: string;
    changes: boolean;
    /** The hash of its automation as the copy read it. */
    baseHash: string;
    asks: Ask[];
}

/** Whether this browser keeps unsaved changes for a device as it is now. */
function hasDraft(r: Loaded): boolean {
    try {
        return keptDraft(localStorage.getItem(draftKey(r.device.id)), {baseHash: r.baseHash, config: r.device.config, move: r.device.move ?? null}) !== null;
    } catch {
        return false;
    }
}

/** Another device read now, and what `copy` would do to it. */
async function planFor(s: DeviceSummary, copy: (to: CopyPlace) => Copied): Promise<Plan> {
    const plan = {id: s.id, name: s.name, area: s.area, here: false};
    try {
        const r = await loadDevice(s.id);
        const to = placeOf(r.device);
        const copied = copy(to);
        const asks: Ask[] = [...(r.device.automation ? [] : ["new" as const]), ...(hasDraft(r) ? ["draft" as const] : [])];
        return {...plan, copied, changes: changes(copied, to), baseHash: r.baseHash, asks};
    } catch (e) {
        return {...plan, copied: null, error: (e as Error).message, changes: false, baseHash: "", asks: []};
    }
}

const askKey = (p: Plan, a: Ask) => `${p.id}:${a}`;
/** Whether a plan is copied: it changes something, and each of its questions is ticked. */
const goes = (p: Plan, yes: ReadonlySet<string>) => p.changes && p.asks.every((a) => yes.has(askKey(p, a)));

/** Why a plan isn't copied, in a few words. */
function whyNot(p: Plan): string {
    if (!p.copied) return `it couldn't be read (${p.error})`;
    if (p.copied.refused) return p.copied.refused;
    if (!p.changes) return "it already had it all";
    return "its question wasn't ticked";
}

/** A sheet over the page (in document.body: a card can trap a fixed sheet). Escape and the backdrop close it, unless it is busy. */
function Sheet({title, busy, onClose, children}: {title: string; busy: boolean; onClose: () => void; children: ComponentChildren}) {
    useEffect(() => {
        const esc = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    }, [busy]);
    return createPortal(
        // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it (above); a click on the backdrop is a convenience
        // biome-ignore lint/a11y/noStaticElementInteractions: the backdrop, not a control
        <div class="palette-back" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
            <section class="dialog sheet copy-sheet" role="dialog" aria-modal="true" aria-label={title}>
                <div class="card-head">
                    <h2>{title}</h2>
                    <button type="button" class="icon-btn" aria-label="Close" disabled={busy} onClick={onClose}>
                        <Icon name="x" size={18} />
                    </button>
                </div>
                {children}
            </section>
        </div>,
        document.body,
    );
}

/** A tick with its words. */
function Tick({on, onChange, children, name}: {on: boolean; onChange: (on: boolean) => void; children: ComponentChildren; name?: string}) {
    return (
        <label class="check copy-tick">
            <input type="checkbox" checked={on} data-copy-tick={name} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
            <span>{children}</span>
        </label>
    );
}

/** A device as the device list draws it, small. */
function Pic({d}: {d: DeviceSummary}) {
    const p = previews.value[d.id];
    return (
        <span class="copy-pic">
            {p ? (
                <Drawing model={d.model} buttons={p.buttons} night={false} backlight={p.backlight} caps={p.caps} finish={p.finish} mini />
            ) : (
                <span class="pic-blank" />
            )}
        </span>
    );
}

/** Devices by room, in the device list's order, narrowed by a search; `row` draws each. */
function ByRoom({list, row}: {list: DeviceSummary[]; row: (d: DeviceSummary) => ComponentChildren}) {
    const [q, setQ] = useState("");
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = list.filter((d) => words.every((w) => `${d.name} ${d.area ?? ""} ${d.model} ${d.modelName}`.toLowerCase().includes(w)));
    const areaOf = (d: DeviceSummary) => d.area ?? "No area";
    const areas = [...new Set(shown.map(areaOf))];
    return (
        <div class="copy-rooms">
            {list.length > 6 && <Search value={q} onInput={setQ} placeholder="Search devices or rooms" />}
            {shown.length === 0 && <p class="small muted">No device matches “{q}”.</p>}
            {areas.map((area) => (
                <section class="copy-room" key={area}>
                    <h4 class="t-overline">{area}</h4>
                    <ul class="copy-devices">
                        {shown
                            .filter((d) => areaOf(d) === area)
                            .map((d) => (
                                <li key={d.id}>{row(d)}</li>
                            ))}
                    </ul>
                </section>
            ))}
        </div>
    );
}

/** A device's name and what it is, beside its drawing. */
function Named({d}: {d: DeviceSummary}) {
    return (
        <span class="copy-named">
            <b>{d.name}</b>
            <small class="t-small muted">
                {d.modelName}
                {d.automation ? "" : " · not set up yet"}
            </small>
        </span>
    );
}

/** What a copy would do, device by device, with the questions some of them ask. */
function Review({plans, yes, onYes}: {plans: Plan[]; yes: ReadonlySet<string>; onYes: (key: string, on: boolean) => void}) {
    return (
        <ul class="copy-plans">
            {plans.map((p) => {
                const refused = p.copied?.refused ?? (p.copied ? undefined : `It couldn't be read: ${p.error}`);
                return (
                    <li class="copy-plan" key={p.id} data-device={p.id} data-goes={String(goes(p, yes))}>
                        <div class="copy-plan-head">
                            <b>{p.name}</b>
                            {p.area && <span class="small muted">{p.area}</span>}
                            {refused ? (
                                <Chip tone="warn" icon="alert">
                                    Not copied
                                </Chip>
                            ) : !p.changes ? (
                                <Chip tone="muted">Already has it all</Chip>
                            ) : p.here ? (
                                <Chip tone="info">Unsaved changes on this page</Chip>
                            ) : (
                                <Chip tone="ok">Saved there when you copy</Chip>
                            )}
                        </div>
                        {refused && <p class="small">{refused}</p>}
                        {!!p.copied?.came.length && (
                            <>
                                <h4 class="t-overline">Comes over</h4>
                                <ul class="move-list copy-came">
                                    {p.copied.came.map((l) => (
                                        <li key={l}>{l}</li>
                                    ))}
                                </ul>
                            </>
                        )}
                        {!!p.copied?.left.length && (
                            <>
                                <h4 class="t-overline">Doesn't come over</h4>
                                <ul class="move-list left copy-left">
                                    {p.copied.left.map((l) => (
                                        <li key={l}>{l}</li>
                                    ))}
                                </ul>
                            </>
                        )}
                        {p.copied?.note && !refused && <p class="small warn-text">{p.copied.note}</p>}
                        {p.changes &&
                            p.asks.map((a) => (
                                <Tick key={a} name={askKey(p, a)} on={yes.has(askKey(p, a))} onChange={(on) => onYes(askKey(p, a), on)}>
                                    {ASKS[a]}
                                </Tick>
                            ))}
                    </li>
                );
            })}
        </ul>
    );
}

/** What became of each device: on this page as unsaved changes, saved, not saved and why, or left alone and why. */
function Outcomes({plans, went, outcomes, onLeave}: {plans: Plan[]; went: ReadonlySet<string>; outcomes: CopyOutcome[]; onLeave: () => void}) {
    return (
        <ul class="copy-plans">
            {plans.map((p) => {
                const o = outcomes.find((x) => x.id === p.id);
                const state = !went.has(p.id) ? "left" : p.here ? "here" : o?.saved ? "saved" : "failed";
                return (
                    <li class="copy-plan copy-outcome" key={p.id} data-device={p.id} data-outcome={state}>
                        <div class="copy-plan-head">
                            <b>{p.name}</b>
                            {state === "saved" && (
                                <Chip tone="ok" icon="check">
                                    {o?.saved && o.created ? "Saved: its automation is made and running" : "Saved"}
                                </Chip>
                            )}
                            {state === "here" && <Chip tone="info">Unsaved changes on this page</Chip>}
                            {state === "failed" && (
                                <Chip tone="bad" icon="alert">
                                    Not saved
                                </Chip>
                            )}
                            {state === "left" && <Chip tone="muted">Left as it was</Chip>}
                            {!p.here && (
                                <a class="small" href={`#/device/${p.id}`} onClick={onLeave}>
                                    Open it
                                </a>
                            )}
                        </div>
                        {state === "saved" && !(o?.saved && o.created) && <p class="small muted">What it had before is under its Earlier versions.</p>}
                        {state === "here" && <p class="small muted">Save this page when you are done.</p>}
                        {state === "failed" && o && !o.saved && <p class="small">{o.error}</p>}
                        {state === "left" && <p class="small muted">Not copied: {whyNot(p)}</p>}
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * The sheet's second and third steps: the plans to read, then Copy, then what became of each. `onHere` puts this
 * device's own copy into the page's unsaved changes.
 */
function ReviewAndCopy({
    plans,
    onHere,
    onBack,
    onClose,
    onBusy,
}: {
    plans: Plan[];
    onHere: (config: DeviceConfig) => void;
    onBack: () => void;
    onClose: () => void;
    onBusy: (busy: boolean) => void;
}) {
    const [yes, setYes] = useState<ReadonlySet<string>>(new Set());
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<{went: ReadonlySet<string>; outcomes: CopyOutcome[]} | null>(null);
    const going = plans.filter((p) => goes(p, yes));
    const elsewhere = going.filter((p) => !p.here);
    const here = going.find((p) => p.here);
    const copy = async () => {
        if (here?.copied) onHere(here.copied.config);
        if (elsewhere.length === 0) {
            toast("Copied: the changes are unsaved until you save", "ok");
            onClose();
            return;
        }
        setBusy(true);
        onBusy(true);
        const outcomes = await saveCopies(
            elsewhere.flatMap((p) => (p.copied ? [{id: p.id, name: p.name, config: p.copied.config, baseHash: p.baseHash}] : [])),
            async (c) => {
                const r = await saveDevice(c.id, c.config, c.baseHash);
                return r.ok ? {ok: true, created: r.created} : {ok: false, error: r.error};
            },
        );
        for (const o of outcomes) {
            if (!o.saved) continue;
            // the unsaved changes it had were made from the version this save replaced: its question said they go
            try {
                localStorage.removeItem(draftKey(o.id));
            } catch {
                /* no storage: nothing kept */
            }
            // its page, when opened, shows what it has now
            await loadDevice(o.id).catch(() => {});
        }
        await loadAll();
        setBusy(false);
        onBusy(false);
        setDone({went: new Set(going.map((p) => p.id)), outcomes});
    };
    if (done)
        return (
            <>
                <Outcomes plans={plans} went={done.went} outcomes={done.outcomes} onLeave={onClose} />
                <div class="dialog-btns">
                    <button type="button" class="btn primary copy-close" onClick={onClose}>
                        Done
                    </button>
                </div>
            </>
        );
    const nothing = plans.every((p) => !p.changes);
    return (
        <>
            <p class="small muted">
                {nothing
                    ? "Nothing to copy: see why below."
                    : "Nothing is changed yet. On this device a copy lands as unsaved changes. On another it is saved at once, as its own page saves it: if its automation changed meanwhile it is left alone, and what it had before is kept under its Earlier versions."}
            </p>
            <Review
                plans={plans}
                yes={yes}
                onYes={(key, on) => {
                    const next = new Set(yes);
                    if (on) next.add(key);
                    else next.delete(key);
                    setYes(next);
                }}
            />
            <div class="dialog-btns">
                <button type="button" class="btn copy-back" disabled={busy} onClick={onBack}>
                    Back
                </button>
                <button type="button" class="btn primary copy-go" disabled={busy || going.length === 0} onClick={copy}>
                    {busy
                        ? "Saving…"
                        : elsewhere.length
                          ? `Copy, and save on ${elsewhere.length} device${elsewhere.length === 1 ? "" : "s"}`
                          : here
                            ? "Copy into this page"
                            : "Copy"}
                </button>
            </div>
        </>
    );
}

/** A button as its device has it: its name, and its engraving or what it does when that says more. */
const buttonWords = (b: {label: string; caption: string}) => (b.caption && b.caption !== b.label ? `${b.label} · ${b.caption}` : b.label);

const WHAT_IT_CONTROLS = "its Targets, a Scene's lights and its LED watches";

/**
 * "Copy to…" on a button's panel: this button's set-up onto other buttons, of this device (from the page as it is, into
 * its unsaved changes) and of other devices (from what this device has saved, saved there).
 */
export function CopyButton({
    d,
    draft,
    n,
    edit,
}: {
    d: DeviceDetail;
    draft: DeviceConfig;
    n: number;
    edit: (fn: (c: DeviceConfig) => DeviceConfig | undefined) => void;
}) {
    const [open, setOpen] = useState(false);
    const [mine, setMine] = useState<number[]>([]);
    const [theirs, setTheirs] = useState<Record<string, number[]>>({});
    /** What it controls comes too: on this device yes, to start with; on another those are other lights, so no. */
    const [withMine, setWithMine] = useState(true);
    const [withTheirs, setWithTheirs] = useState(false);
    const [plans, setPlans] = useState<Plan[] | null>(null);
    const [busy, setBusy] = useState(false);
    const label = d.buttons[n - 1]?.label ?? `Button ${n}`;
    const unsaved = !same(draft, d.config);
    const others = (devices.value ?? []).filter((x) => x.id !== d.id);
    const picked = others.filter((x) => theirs[x.id]?.length);
    const start = () => {
        setMine([]);
        setTheirs({});
        setWithMine(true);
        setWithTheirs(false);
        setPlans(null);
        setOpen(true);
    };
    const toggle = (list: number[], b: number, on: boolean) => (on ? [...list, b] : list.filter((x) => x !== b));
    const next = async () => {
        // this device as the page has it, edits and all: its own buttons are copied within the page
        const here: CopyPlace = {...placeOf(d), config: draft};
        const from = {place: here, button: n};
        setBusy(true);
        const own = mine.length ? copyButton(from, here, mine, {targets: withMine}) : null;
        const elsewhere = await Promise.all(picked.map((s) => planFor(s, (to) => copyButton(from, to, theirs[s.id], {targets: withTheirs}))));
        setBusy(false);
        setPlans([
            ...(own ? [{id: d.id, name: d.name, area: d.area, here: true, copied: own, changes: changes(own, here), baseHash: "", asks: []}] : []),
            ...elsewhere,
        ]);
    };
    return (
        <div class="row-action copy-row">
            <button type="button" class="btn small" data-copy="button" disabled={readOnly.value} onClick={start}>
                <Icon name="copy" size={14} /> Copy to…
            </button>
            {open && (
                <Sheet title={`Copy ${label}'s set-up`} busy={busy} onClose={() => setOpen(false)}>
                    {plans ? (
                        <ReviewAndCopy
                            plans={plans}
                            onHere={(config) => edit(() => structuredClone(config))}
                            onBack={() => setPlans(null)}
                            onClose={() => setOpen(false)}
                            onBusy={setBusy}
                        />
                    ) : (
                        <>
                            <p class="small muted">
                                What a tap, a double, triple and quadruple tap and a hold do, and the LED colours. Pick the buttons it goes onto: you see what
                                comes over before anything is changed.
                            </p>
                            {d.buttons.length > 1 && (
                                <section class="copy-group">
                                    <h3 class="t-subhead">On this device</h3>
                                    <div class="copy-pills">
                                        {d.buttons
                                            .filter((b) => b.number !== n)
                                            .map((b) => (
                                                <label class="check-pill" key={b.number}>
                                                    <input
                                                        type="checkbox"
                                                        data-copy-button={`${d.id}:${b.number}`}
                                                        checked={mine.includes(b.number)}
                                                        onChange={(e) => setMine(toggle(mine, b.number, (e.target as HTMLInputElement).checked))}
                                                    />
                                                    {b.label}
                                                </label>
                                            ))}
                                    </div>
                                    <Tick on={withMine} onChange={setWithMine} name="mine">
                                        With what it controls: {WHAT_IT_CONTROLS}.
                                    </Tick>
                                    <p class="small muted">It lands here as unsaved changes, with the rest of what you have edited.</p>
                                </section>
                            )}
                            <section class="copy-group">
                                <h3 class="t-subhead">On other devices</h3>
                                {unsaved ? (
                                    <p class="note copy-save-first">Save this device first: what it has saved is what other devices get.</p>
                                ) : others.length === 0 ? (
                                    <p class="small muted">There is no other device.</p>
                                ) : (
                                    <>
                                        <Tick on={withTheirs} onChange={setWithTheirs} name="theirs">
                                            With what it controls: {WHAT_IT_CONTROLS}. Without the tick, each button keeps its own.
                                        </Tick>
                                        <ByRoom
                                            list={others}
                                            row={(x) => (
                                                <div class="copy-device">
                                                    <Pic d={x} />
                                                    <Named d={x} />
                                                    <span class="copy-pills">
                                                        {(previews.value[x.id]?.buttons ?? []).map((b) => (
                                                            <label class="check-pill" key={b.number}>
                                                                <input
                                                                    type="checkbox"
                                                                    data-copy-button={`${x.id}:${b.number}`}
                                                                    checked={(theirs[x.id] ?? []).includes(b.number)}
                                                                    onChange={(e) =>
                                                                        setTheirs({
                                                                            ...theirs,
                                                                            [x.id]: toggle(
                                                                                theirs[x.id] ?? [],
                                                                                b.number,
                                                                                (e.target as HTMLInputElement).checked,
                                                                            ),
                                                                        })
                                                                    }
                                                                />
                                                                {buttonWords(b)}
                                                            </label>
                                                        ))}
                                                    </span>
                                                </div>
                                            )}
                                        />
                                    </>
                                )}
                            </section>
                            <div class="dialog-btns">
                                <span class="small muted copy-count">
                                    {mine.length + picked.length === 0
                                        ? "Nothing picked yet"
                                        : listWords([
                                              ...(mine.length ? [`${mine.length} button${mine.length === 1 ? "" : "s"} here`] : []),
                                              ...(picked.length ? [`${picked.length} other device${picked.length === 1 ? "" : "s"}`] : []),
                                          ])}
                                </span>
                                <button type="button" class="btn" onClick={() => setOpen(false)}>
                                    Cancel
                                </button>
                                <button type="button" class="btn primary copy-next" disabled={busy || mine.length + picked.length === 0} onClick={next}>
                                    {busy ? "Reading…" : "See what comes over"}
                                </button>
                            </div>
                        </>
                    )}
                </Sheet>
            )}
        </div>
    );
}

/**
 * "Copy its set-up to…" in a device page's header: every button and the automation's settings, as this device has them
 * saved, onto other devices of its model, each saved as its own page saves it.
 */
export function CopyDevice({d, unsaved}: {d: DeviceDetail; unsaved: boolean}) {
    const [open, setOpen] = useState(false);
    const [picked, setPicked] = useState<string[]>([]);
    const [targets, setTargets] = useState(false);
    const [plans, setPlans] = useState<Plan[] | null>(null);
    const [busy, setBusy] = useState(false);
    const alike = (devices.value ?? []).filter((x) => x.id !== d.id && x.model === d.model);
    const why = !d.automation
        ? "Save this device first: it has no set-up to copy yet"
        : unsaved
          ? "Save this device first: what it has saved is what the others get"
          : alike.length === 0
            ? `There is no other ${d.modelName.toLowerCase()} to copy it to`
            : undefined;
    const start = () => {
        setPicked([]);
        setTargets(false);
        setPlans(null);
        setOpen(true);
    };
    const next = async () => {
        const cat = catalogue.value;
        const from = placeOf(d);
        const names = cat ? {inputs: new Map(Object.entries(cat.inputs)), sections: cat.sections} : undefined;
        setBusy(true);
        const all = await Promise.all(alike.filter((x) => picked.includes(x.id)).map((s) => planFor(s, (to) => copyDevice(from, to, {targets}, names))));
        setBusy(false);
        setPlans(all);
    };
    return (
        <>
            <button type="button" class="btn" data-copy="device" disabled={!!why || readOnly.value} title={why} onClick={start}>
                <Icon name="copy" size={16} /> Copy its set-up to…
            </button>
            {open && (
                <Sheet title={`Copy ${d.name}'s set-up`} busy={busy} onClose={() => setOpen(false)}>
                    {plans ? (
                        <ReviewAndCopy plans={plans} onHere={() => {}} onBack={() => setPlans(null)} onClose={() => setOpen(false)} onBusy={setBusy} />
                    ) : (
                        <>
                            <p class="small muted">
                                Every button and the automation's settings, as this device has them saved, onto other devices of its model (
                                {d.modelName.toLowerCase()}). Each keeps the device it is for. You see what comes over before anything is saved.
                            </p>
                            <Tick on={targets} onChange={setTargets} name="targets">
                                With what it controls: each button's Targets, Scene lights and LED watches, its Room extras and its Room lights. Without the
                                tick, each device keeps its own.
                            </Tick>
                            <div class="copy-all">
                                <button type="button" class="btn small" onClick={() => setPicked(picked.length === alike.length ? [] : alike.map((x) => x.id))}>
                                    {picked.length === alike.length ? "Untick all" : `Tick all ${alike.length}`}
                                </button>
                            </div>
                            <ByRoom
                                list={alike}
                                row={(x) => (
                                    <label class="copy-device pickable">
                                        <input
                                            type="checkbox"
                                            data-copy-device={x.id}
                                            checked={picked.includes(x.id)}
                                            onChange={(e) =>
                                                setPicked((e.target as HTMLInputElement).checked ? [...picked, x.id] : picked.filter((id) => id !== x.id))
                                            }
                                        />
                                        <Pic d={x} />
                                        <Named d={x} />
                                    </label>
                                )}
                            />
                            <div class="dialog-btns">
                                <span class="small muted copy-count">
                                    {picked.length ? `${picked.length} device${picked.length === 1 ? "" : "s"}` : "Nothing picked yet"}
                                </span>
                                <button type="button" class="btn" onClick={() => setOpen(false)}>
                                    Cancel
                                </button>
                                <button type="button" class="btn primary copy-next" disabled={busy || picked.length === 0} onClick={next}>
                                    {busy ? "Reading…" : "See what comes over"}
                                </button>
                            </div>
                        </>
                    )}
                </Sheet>
            )}
        </>
    );
}
