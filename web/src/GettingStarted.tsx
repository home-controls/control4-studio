// Getting started: a panel at the top of the device list while a step is left (src/model/getting-started.ts). One line
// per step: a done one is ticked and quiet, the first one to do is open with what is wrong and the button or link that
// fixes it; any line opens on a click. The steps follow the house, so a step ticks as soon as it is done, and with the
// last one the panel goes. It folds to one line by hand (Hide), which this browser remembers until something else goes
// missing.
//
// On the device list the open panel speaks for the c4_device blueprint, so the blueprint's banner isn't drawn there
// too (App.tsx): the banner is back when the panel is folded or gone, and on every other page.
import {computed, signal} from "@preact/signals";
import {useEffect, useRef, useState} from "preact/hooks";
import {type Fix, type StartItem, type Step, staysFolded} from "../../src/model/getting-started";
import {gettingStarted, installStudioBlueprint, loadGettingStarted, meta, startAsked, startZ2mUpdate, z2m} from "./api";
import {confirmIt} from "./kit/dialog";
import {Icon} from "./kit/icons";
import {href} from "./kit/route";
import {toast} from "./kit/toast";
import {Chip} from "./kit/ui";
import {confirmZ2mUpdate} from "./Zigbee2mqttPage";

/** Where this browser keeps what was missing when the panel was folded by hand. */
const FOLD_KEY = "c4s.getting-started.folded";

function keptFold(): string[] | null {
    try {
        const v: unknown = JSON.parse(localStorage.getItem(FOLD_KEY) ?? "null");
        return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : null;
    } catch {
        return null;
    }
}

/** What was missing when the panel was folded by hand; null while it isn't folded. */
const foldedWith = signal<string[] | null>(keptFold());

function fold(missing: string[] | null) {
    foldedWith.value = missing;
    try {
        if (missing) localStorage.setItem(FOLD_KEY, JSON.stringify(missing));
        else localStorage.removeItem(FOLD_KEY);
    } catch {
        // a browser that keeps nothing: it stays folded until the page is read again
    }
}

/** How the panel shows: not at all when nothing is left (or the steps aren't read yet), else open or folded. */
const panel = computed<"none" | "open" | "folded">(() => {
    const g = gettingStarted.value;
    if (!g || g.left === 0) return "none";
    return staysFolded(g.missing, foldedWith.value) ? "folded" : "open";
});

/**
 * Whether Getting started speaks for the c4_device blueprint on the device list, so the blueprint's banner doesn't say
 * the same above it: while the panel is open, and until the steps are read (or the banner would come and go).
 */
export const startSpeaksForBlueprint = computed(() => !startAsked.value || panel.value === "open");

const STATE_WORD = {done: "done", todo: "to do", waiting: "waiting"} as const;

export function GettingStarted({onShow}: {onShow: (filter: "unset" | "problems") => void}) {
    const g = gettingStarted.value;
    const shown = panel.value;
    const root = useRef<HTMLElement>(null);
    /** The item whose fix is under way. */
    const [busy, setBusy] = useState<string | null>(null);
    /** The lines opened or closed by hand, by step and its state: a step that changes state goes back to its own. */
    const [byHand, setByHand] = useState<Record<string, boolean>>({});
    /** Whether a fix was started from here: when its button goes with the step, the keyboard is given the next one. */
    const refocus = useRef(false);
    const leftBefore = useRef<number | null>(null);

    useEffect(() => {
        loadGettingStarted();
    }, []);
    useEffect(() => {
        if (!g) return;
        // folded, and something else went missing, or nothing is: it is no longer folded, and what comes next shows
        if (foldedWith.value && !staysFolded(g.missing, foldedWith.value)) fold(null);
        if (leftBefore.current && g.left === 0) toast("Getting started: everything is in place");
        leftBefore.current = g.left;
        if (refocus.current && (!document.activeElement || document.activeElement === document.body)) {
            refocus.current = false;
            (root.current?.querySelector<HTMLElement>(".gs-step.todo .gs-line") ?? root.current?.querySelector<HTMLElement>(".gs-fold"))?.focus();
        }
    }, [g]);

    if (!g || shown === "none") return null;
    const open = shown === "open";
    const job = z2m.value?.job;
    const running = !!job && !job.finishedAt;

    async function run(item: StartItem, fix: Fix) {
        if (fix.kind === "show") return onShow(fix.filter);
        if (fix.kind === "blueprint") {
            const version = meta.value?.version ?? "";
            const ok = await confirmIt({
                title: fix.replaces ? `Install Studio's ${fix.blueprint} blueprint?` : `Install the ${fix.blueprint} blueprint?`,
                body: fix.replaces
                    ? `This replaces Home Assistant's ${fix.blueprint} blueprint with the copy from Control4 Studio ${version}, and reloads automations. Every ${fix.blueprint} automation then runs on it. The copy it replaces is kept, and can be put back.`
                    : `This adds the ${fix.blueprint} blueprint from Control4 Studio ${version} to Home Assistant, and reloads automations.`,
                confirm: "Install",
                danger: fix.replaces,
            });
            if (!ok) return;
            refocus.current = true;
            setBusy(item.key);
            const err = await installStudioBlueprint(fix.blueprint);
            setBusy(null);
            toast(err ?? `${fix.blueprint} installed; automations reloaded`, err ? "error" : "ok");
        }
        if (fix.kind === "control4-z2m") {
            const release = z2m.value?.releases.find((r) => r.tag === fix.tag) ?? {tag: fix.tag, version: fix.tag.replace(/^v/, ""), candidate: false};
            if (!(await confirmZ2mUpdate(release, [fix.base], fix.install))) return;
            refocus.current = true;
            setBusy(item.key);
            const err = await startZ2mUpdate(fix.tag, [fix.base]);
            setBusy(null);
            if (err) toast(err, "error");
        }
    }

    const fixOf = (step: Step, item: StartItem) => {
        const fix = item.fix;
        if (!fix) return null;
        // the first step to do has the button to press now; the rest are there for whoever wants them
        const cls = `btn small${step.id === g.next && !item.optional ? " primary" : ""}`;
        if (fix.kind === "guide")
            return (
                <a class={cls} href={fix.href} target="_blank" rel="noreferrer">
                    {fix.label}
                    <Icon name="external" size={13} />
                </a>
            );
        if (fix.kind === "tab")
            return (
                <a class={cls} href={href("zigbee2mqtt")}>
                    {fix.label}
                </a>
            );
        const waits = fix.kind === "control4-z2m" && running;
        return (
            <button
                type="button"
                class={cls}
                disabled={busy !== null || waits}
                title={waits ? "control4-z2m is being put on an instance now: one at a time" : undefined}
                onClick={() => run(item, fix)}
            >
                {busy === item.key ? "Working…" : fix.label}
            </button>
        );
    };

    /** What the last run of control4-z2m is doing or did, under its step: an update takes a while, and can fail. */
    const runNote = () => {
        if (!job) return null;
        const names = job.steps.map((s) => s.base).join(", ");
        if (running)
            return (
                <p class="small gs-run" role="status">
                    Putting control4-z2m {job.tag} on {names}. {job.phase ? `${job.phase}… ` : ""}This step ticks when the instance reports the new release.
                </p>
            );
        const failed = job.error ?? job.steps.find((s) => s.state === "failed")?.result;
        if (!failed) return null;
        return (
            <p class="small warn-text gs-run">
                The last run of control4-z2m {job.tag} on {names} didn't go through: {failed}. <a href={href("zigbee2mqtt")}>The Zigbee2MQTT tab</a> has each
                step.
            </p>
        );
    };

    return (
        <section class={`card getting-started${open ? "" : " folded"}`} aria-labelledby="gs-title" ref={root}>
            <header class="gs-head">
                <h2 id="gs-title" class="t-subhead gs-heading">
                    Getting started
                </h2>
                <span class="gs-left muted">
                    {g.left} of {g.steps.length} steps left
                </span>
                <button type="button" class="link-btn gs-fold" aria-expanded={open} aria-controls="gs-steps" onClick={() => fold(open ? g.missing : null)}>
                    {open ? "Hide" : "Show"}
                </button>
            </header>
            <ol id="gs-steps" class="gs-steps" hidden={!open}>
                {g.steps.map((s, i) => {
                    const key = `${s.id}:${s.state}`;
                    const isOpen = byHand[key] ?? s.id === g.next;
                    return (
                        <li class={`gs-step ${s.state}${isOpen ? " open" : ""}`} key={s.id} data-step={s.id}>
                            <button
                                type="button"
                                class="gs-line"
                                aria-expanded={isOpen}
                                aria-controls={`gs-${s.id}`}
                                onClick={() => setByHand({...byHand, [key]: !isOpen})}
                            >
                                <span class="gs-mark" aria-hidden="true">
                                    {s.state === "done" ? <Icon name="check" size={14} /> : i + 1}
                                </span>
                                <span class="gs-words">
                                    <span class="gs-title">{s.title}</span>
                                    <span class="sr-only"> ({STATE_WORD[s.state]}): </span>
                                    <span class="gs-summary">{s.summary}</span>
                                </span>
                            </button>
                            <div id={`gs-${s.id}`} class="gs-body" hidden={!isOpen}>
                                <p class="small muted gs-about">{s.about}</p>
                                {s.items.length > 0 && (
                                    <ul class="plain gs-items">
                                        {s.items.map((x) => (
                                            <li key={x.key} class={x.optional ? "optional" : undefined}>
                                                <span class="gs-text">
                                                    {x.text}
                                                    {x.optional && (
                                                        <>
                                                            {" "}
                                                            <Chip tone="muted">Optional</Chip>
                                                        </>
                                                    )}
                                                </span>
                                                {fixOf(s, x)}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {s.id === "control4-z2m" && runNote()}
                            </div>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}
