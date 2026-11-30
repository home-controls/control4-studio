// What a device's buttons last did, and why: the Recent list under its drawing, and a button's last press on its
// panel. The runs are its c4_device automation's, read from Home Assistant's traces by the server (api/devices/<id>/runs)
// when the page opens and after each press on the wall; Studio keeps none. Each run links to its trace in Home Assistant.
import {useEffect, useRef, useState} from "preact/hooks";
import type {LedCall} from "../../src/model/c4-device-run";
import {PALETTE} from "../../src/model/profiles";
import {actWords, foldRuns, lastPressOf, ledWords, type RunGroup, type RunView, STORED_TRACES} from "../../src/model/run-view";
import {lastPress, loadRuns, meta} from "./api";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";

/** A device's recent runs as the page has them: the lines of the list, or why there are none yet. */
export interface Recent {
    /** The device they are of: a page that has moved on to another device shows none of them. */
    of: string;
    status: "reading" | "read" | "failed";
    /** The device's c4_device automation, for the links to its traces; null when it has none. */
    automation: string | null;
    groups: RunGroup[];
    /** How many runs Home Assistant keeps for an automation. */
    kept: number;
    error?: string;
    /** Reads them again, now. */
    again: () => void;
}

/** A press's runs come over the next second or so (each event of the press starts one): the first read waits for them. */
const AFTER_PRESS_MS = 1_500;
/** Then once more, for the runs that follow a press: the LEDs repainting as the lights change. */
const SETTLED_MS = 3_500;
/** A run still going (waiting for the tap count, a held button) is read again this often, this many times at most. */
const RUNNING_EVERY_MS = 2_000;
const RUNNING_READS = 8;

/** Nothing read yet for device `id`. */
const unread = (id: string): Omit<Recent, "again"> => ({of: id, status: "reading", automation: null, groups: [], kept: STORED_TRACES});

/**
 * A device's recent runs: read when its page opens, when its automation is saved (`version`), and after each press on
 * the wall, a moment later so the press's runs are there; then until none of them is still running.
 */
export function useRecent(id: string, version: string): Recent {
    const [state, setState] = useState(() => unread(id));
    const reader = useRef<(after: number, then: number[]) => void>(() => {});
    useEffect(() => {
        // not before the page itself is read (`version` is empty until then): one read as it opens, not two
        if (!version) return;
        let gone = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const read = (then: number[], left: number) =>
            loadRuns(id).then(
                (r) => {
                    if (gone) return;
                    setState({of: id, status: "read", automation: r.automation, groups: foldRuns(r.runs), kept: r.kept});
                    const running = r.runs.some((x) => x.outcome === "running");
                    const next = then[0] ?? (running && left > 0 ? RUNNING_EVERY_MS : undefined);
                    if (next !== undefined) timer = setTimeout(() => read(then.slice(1), then.length ? left : left - 1), next);
                },
                (e: Error) => {
                    // what was read before stays, with why this read failed
                    if (!gone) setState((s) => ({...(s.of === id ? s : unread(id)), status: "failed", error: e.message}));
                },
            );
        reader.current = (after, then) => {
            clearTimeout(timer);
            timer = setTimeout(() => read(then, RUNNING_READS), after);
        };
        read([], RUNNING_READS);
        return () => {
            gone = true;
            clearTimeout(timer);
            reader.current = () => {};
        };
    }, [id, version]);
    const press = lastPress.value;
    useEffect(() => {
        if (press && press.device === id) reader.current(AFTER_PRESS_MS, [SETTLED_MS]);
    }, [press?.at]);
    const again = () => reader.current(0, []);
    // another device's runs are not this one's: until its own are read, it is reading
    return {...(state.of === id ? state : unread(id)), again};
}

/** A run's time: the time of day, with the date when it was not today. Its title has both. */
function RunTime({at}: {at: string}) {
    const when = new Date(at);
    const today = when.toDateString() === new Date().toDateString();
    const time = when.toLocaleTimeString([], {hour: "numeric", minute: "2-digit", second: "2-digit"});
    return (
        <time class="run-at" dateTime={at} title={when.toLocaleString()}>
            {today ? time : `${when.toLocaleDateString([], {month: "short", day: "numeric"})} ${time}`}
        </time>
    );
}

/**
 * The link to a run's trace in Home Assistant, built as the page's other links to Home Assistant are (its own address
 * for a trace: /config/automation/trace/<automation id>?run_id=<run id>). The demo house has none to open.
 */
function TraceLink({automation, run}: {automation: string; run: string}) {
    const live = meta.value?.mode === "live";
    return (
        <a
            class="run-trace t-small"
            href={`/config/automation/trace/${encodeURIComponent(automation)}?run_id=${encodeURIComponent(run)}`}
            target="_top"
            title="Open this run's trace in Home Assistant: every step it took"
            onClick={(e) => {
                if (live) return;
                e.preventDefault();
                toast("The demo house has no Home Assistant to open a trace in", "info");
            }}
        >
            <Icon name="external" size={12} /> Trace
        </a>
    );
}

/** One LED call: its colour as a dot, and in words. */
function LedCallNote({call}: {call: LedCall}) {
    const off = call.color === "Off" || call.brightness <= 0;
    return (
        <span class="run-led">
            <span class={`led-dot${off ? " off" : ""}`} style={off ? undefined : {background: PALETTE[call.color] ?? "#000"}} />
            {ledWords(call)}
        </span>
    );
}

/** What a run did: what it is in a word or two, then its acts in words and its LED calls. */
function RunDid({run}: {run: RunView}) {
    return (
        <>
            <b class="run-did">{run.did}</b>
            {run.acts.length > 0 && <span class="run-acts"> · {run.acts.map(actWords).join("; ")}</span>}
            {run.leds.map((call) => (
                <LedCallNote call={call} />
            ))}
        </>
    );
}

/** Why a run did nothing or stopped, under it. */
function RunWhy({run}: {run: RunView}) {
    if (!run.why) return null;
    return (
        <p class="run-why t-small">
            {run.outcome === "stopped" && <Icon name="alert" size={12} class="inline-icon" />}
            {run.why}
        </p>
    );
}

/** One line of the list: a press (or a burst of LED runs) by the run that says most, with the rest of its runs folded under it. */
function RunLine({group, labels, automation, onPick}: {group: RunGroup; labels: readonly string[]; automation: string; onPick: (button: number) => void}) {
    const {head, runs} = group;
    const button = head.button;
    const rest = runs.filter((r) => r !== head);
    return (
        <li class={`run ${head.outcome}`}>
            <div class="run-line t-small">
                <RunTime at={head.at} />
                <span class="run-what">
                    {button !== null && (
                        <>
                            <button type="button" class="run-button" title="Show this button's set-up" onClick={() => onPick(button)}>
                                {labels[button - 1] ?? `Button ${button}`}
                            </button>{" "}
                        </>
                    )}
                    <RunDid run={head} />
                </span>
                <TraceLink automation={automation} run={head.id} />
            </div>
            <RunWhy run={head} />
            {rest.length > 0 && (
                <details class="run-more t-small">
                    <summary class="run-count">
                        {rest.length} more run{rest.length === 1 ? "" : "s"} {button === null ? "like it" : "of this press"}
                    </summary>
                    <ul>
                        {rest.map((r) => (
                            <li key={r.id} class={`run ${r.outcome}`}>
                                <div class="run-line">
                                    <RunTime at={r.at} />
                                    <span class="run-what">
                                        <RunDid run={r} />
                                    </span>
                                    <TraceLink automation={automation} run={r.id} />
                                </div>
                                <RunWhy run={r} />
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </li>
    );
}

/**
 * Recent: what the device's buttons last did, newest first, under its drawing. A press is one line (its runs that did
 * nothing by design are folded under the one that acted), and so is a burst of LED repaints. It says what Home
 * Assistant keeps, since that is all there is to show.
 */
export function RecentList({recent, labels, onPick}: {recent: Recent; labels: readonly string[]; onPick: (button: number) => void}) {
    const {status, automation, groups, kept} = recent;
    return (
        <section class="recent" aria-label="Recent" aria-busy={status === "reading"}>
            <div class="recent-head">
                <h3 class="group-title t-overline">Recent</h3>
                <button type="button" class="icon-btn recent-again" aria-label="Read the recent runs again" title="Read again" onClick={recent.again}>
                    <Icon name="refresh" size={14} />
                </button>
            </div>
            {status === "failed" && (
                <p class="recent-note failed t-small" role="alert">
                    <Icon name="alert" size={14} class="inline-icon" />
                    Couldn't read what its buttons last did: {recent.error}{" "}
                    <button type="button" class="btn small" onClick={recent.again}>
                        Try again
                    </button>
                </p>
            )}
            {status === "reading" && <p class="recent-note t-small muted">Reading what its buttons last did…</p>}
            {status === "read" && !automation && <p class="recent-note t-small muted">Nothing yet: this device has no automation. Save makes it.</p>}
            {status === "read" && automation && groups.length === 0 && (
                <p class="recent-note t-small muted">Nothing yet. Press a button on the wall: what it did shows here.</p>
            )}
            {automation && groups.length > 0 && (
                <ol class="recent-list">
                    {groups.map((g) => (
                        <RunLine key={g.head.id} group={g} labels={labels} automation={automation} onPick={onPick} />
                    ))}
                </ol>
            )}
            {automation && status !== "reading" && (
                <p class="recent-note t-small muted">
                    Home Assistant keeps an automation's last {kept} runs, and one press is several: this is the last press or two. Studio keeps none.
                </p>
            )}
        </section>
    );
}

/** A button's last press, on its panel: when, what it did, and why if it did nothing. Nothing to say for a device with no automation. */
export function LastPress({recent, button}: {recent: Recent; button: number}) {
    if (recent.status === "reading" || !recent.automation) return null;
    const head = lastPressOf(recent.groups, button)?.head;
    if (!head)
        return <p class="last-press t-small muted">No press of this button among the runs Home Assistant still has (its automation's last {recent.kept}).</p>;
    return (
        <div class={`last-press run ${head.outcome}`}>
            <div class="run-line t-small">
                <span class="muted">Last press</span>
                <RunTime at={head.at} />
                <span class="run-what">
                    <RunDid run={head} />
                </span>
                <TraceLink automation={recent.automation} run={head.id} />
            </div>
            <RunWhy run={head} />
        </div>
    );
}
