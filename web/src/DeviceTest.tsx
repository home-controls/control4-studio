// Test this device: a guided test of a Control4 device Studio can't set up yet, opened from its card in the device list
// (src/model/device-test.ts says what it is). Four steps, one after another: who it is (with its firmware, asked), ask it
// the read-only questions, press each button (tap, double-tap, hold) while Studio listens, and the report. The report is
// shown in the Device test form's fields, cleaned of private data, for the person to read and change; Open on GitHub
// opens the form with it filled in (a link the browser opens: nothing is sent before), and Download saves it as JSON.
//
// Nothing here changes the device: the server asks only read-only questions and refuses any other (device-test.ts).
import {useEffect, useMemo, useState} from "preact/hooks";
import {
    type Answer,
    afterButton,
    answerWords,
    type DeviceTestFields,
    FIRMWARE_QUESTION,
    firmwareOf,
    GESTURES,
    type Heard,
    heardWords,
    type Press,
    QUESTIONS,
    recordPress,
    type Saw,
    stepsFor,
    testFields,
    testFile,
    testFileName,
    testLink,
    testVersions,
    type WhoItIs,
} from "../../src/model/device-test";
import {cleanText} from "../../src/model/report-clean";
import {askDevice, listenToDevice, loadDeviceTest, unsupported} from "./api";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {Card, copyText, KV} from "./kit/ui";

/** The steps' names, as the head of the page lists them. */
const STAGES = ["Who it is", "Ask it", "Press each button", "The report"] as const;
const stageOf = (kind: string) => (kind === "who" ? 0 : kind === "ask" ? 1 : kind === "press" ? 2 : 3);

export function DeviceTest({id}: {id: string}) {
    const u = unsupported.value.find((x) => x.id === id);
    const [who, setWho] = useState<WhoItIs | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [answers, setAnswers] = useState<Answer[]>([]);
    /** The question being asked now, if one is. */
    const [asking, setAsking] = useState<string | null>(null);
    const [at, setAt] = useState(0);
    const [presses, setPresses] = useState<Press[]>([]);
    const [skipped, setSkipped] = useState<number[]>([]);
    /** What the press step heard; null before it listens, and while it does. */
    const [heard, setHeard] = useState<Heard[] | null>(null);
    const [listening, setListening] = useState(false);
    const [fields, setFields] = useState<DeviceTestFields | null>(null);
    const steps = useMemo(() => stepsFor(who?.positions ?? []), [who]);
    const step = steps[at];

    /** Asks the device each question in turn, keeping what each got. */
    const ask = async (questions: readonly string[]) => {
        for (const q of questions) {
            setAsking(q);
            const r = await askDevice(id, q).catch((e: unknown) => ({ok: false as const, error: e instanceof Error ? e.message : String(e)}));
            const a: Answer = r.ok ? r.body : {question: q, reply: null, ms: 0, error: r.error};
            setAnswers((all) => [...all.filter((x) => x.question !== q), a]);
        }
        setAsking(null);
    };

    useEffect(() => {
        let gone = false;
        loadDeviceTest(id).then(
            (w) => {
                if (gone) return;
                setWho(w);
                // its firmware, with who it is
                ask([FIRMWARE_QUESTION]);
            },
            (e: unknown) => !gone && setError(e instanceof Error ? e.message : String(e)),
        );
        return () => {
            gone = true;
        };
    }, [id]);

    const listen = async () => {
        if (step?.kind !== "press") return;
        setHeard(null);
        setListening(true);
        const r = await listenToDevice(id, step.button, step.gesture).catch((e: unknown) => ({ok: false as const, error: String(e)}));
        setListening(false);
        if (!r.ok) {
            toast(`Couldn't listen to the device: ${r.error}`, "error");
            return;
        }
        setHeard(r.body.heard);
    };
    const saw = (s: Exclude<Saw, null>) => {
        if (step?.kind !== "press" || !heard) return;
        setPresses((all) => recordPress(all, {button: step.button, gesture: step.gesture, heard, saw: s}));
        setHeard(null);
        setAt(at + 1);
    };
    const skip = () => {
        if (step?.kind !== "press") return;
        setSkipped((s) => [...new Set([...s, step.button])]);
        setHeard(null);
        setAt(afterButton(steps, at, step.button));
    };
    // the report, made when the test reaches it, then the person's to change
    useEffect(() => {
        if (who && step?.kind === "report" && !fields) setFields(testFields({who, answers, presses, skipped}));
    }, [step?.kind]);

    const title = u ? u.name : "Test this device";
    if (error)
        return (
            <Frame title={title} u={u}>
                <div class="banner bad">Can't test this device: {error}</div>
            </Frame>
        );
    if (!who || !step)
        return (
            <Frame title={title} u={u}>
                <p class="muted">Finding the device in Zigbee2MQTT…</p>
            </Frame>
        );
    const stage = stageOf(step.kind);
    const firmware = firmwareOf(answers.find((a) => a.question === FIRMWARE_QUESTION));
    const rest = QUESTIONS.filter((q) => q !== FIRMWARE_QUESTION);
    const asked = rest.filter((q) => answers.some((a) => a.question === q)).length;

    return (
        <Frame title={title} u={u}>
            <ol class="test-stages" aria-label="Steps">
                {STAGES.map((s, i) => (
                    <li key={s} class={`test-stage${i < stage ? " done" : i === stage ? " now" : ""}`} aria-current={i === stage ? "step" : undefined}>
                        {s}
                    </li>
                ))}
            </ol>

            <Card title="1. Who it is" class="test-who">
                <KV
                    rows={[
                        ["Model", who.reportedModel ? `${who.model} (checked in as ${who.reportedModel})` : who.model],
                        [
                            "Zigbee2MQTT's definition",
                            who.definition ? `${who.definition.vendor} ${who.definition.model}: ${who.definition.description}` : "None found",
                        ],
                        ["It exposes", who.exposes.join("; ") || "Nothing"],
                        [
                            "Firmware",
                            asking === FIRMWARE_QUESTION
                                ? "Asking it…"
                                : (firmware ?? (who.softwareBuild ? `${who.softwareBuild} (Zigbee2MQTT's)` : "It didn't say")),
                        ],
                        ["Versions", testVersions(who)],
                        [
                            "Button positions",
                            `${who.positions.join(", ")}${who.positionsFrom === "unknown" ? " (it doesn't say: skip the ones it hasn't got)" : ""}`,
                        ],
                    ]}
                />
                {stage === 0 && (
                    <div class="test-actions">
                        <button type="button" class="btn primary" disabled={asking !== null} onClick={() => setAt(1)}>
                            Next: ask it
                        </button>
                    </div>
                )}
            </Card>

            {stage >= 1 && (
                <Card title="2. Ask it" class="test-ask">
                    <p class="small muted">
                        Studio asks the device {rest.length} questions about its buttons and LEDs, one at a time. They only read: nothing on the device changes.
                        Each takes a moment.
                    </p>
                    <ul class="plain test-answers">
                        {rest.map((q) => {
                            const a = answers.find((x) => x.question === q);
                            return (
                                <li key={q} class={`test-answer${a ? (a.reply ? " answered" : " unanswered") : ""}`}>
                                    <code>{q}</code> <span class="muted">{asking === q ? "asking…" : a ? answerWords(a) : ""}</span>
                                </li>
                            );
                        })}
                    </ul>
                    {stage === 1 && (
                        <div class="test-actions">
                            {asked < rest.length ? (
                                <button type="button" class="btn primary" disabled={asking !== null} onClick={() => ask(rest)}>
                                    {asking ? `Asking ${asked + 1} of ${rest.length}…` : `Ask the ${rest.length} questions`}
                                </button>
                            ) : (
                                <button type="button" class="btn primary" onClick={() => setAt(2)}>
                                    Next: press each button
                                </button>
                            )}
                        </div>
                    )}
                </Card>
            )}

            {stage >= 2 && (
                <Card title="3. Press each button" class="test-press">
                    {step.kind === "press" ? (
                        <PressStep
                            button={step.button}
                            gesture={step.gesture}
                            positions={who.positions}
                            heard={heard}
                            listening={listening}
                            onListen={listen}
                            onSaw={saw}
                            onSkip={skip}
                        />
                    ) : (
                        <p class="small muted">
                            {presses.length} press{presses.length === 1 ? "" : "es"} recorded
                            {skipped.length ? `; button${skipped.length === 1 ? "" : "s"} ${skipped.join(", ")} skipped` : ""}.
                        </p>
                    )}
                </Card>
            )}

            {stage === 3 && fields && <ReportStep who={who} fields={fields} onChange={setFields} result={{who, answers, presses, skipped}} />}
        </Frame>
    );
}

/** The page around the steps: back to the list, the device's name and model, and what the test does. */
function Frame({title, u, children}: {title: string; u: (typeof unsupported.value)[number] | undefined; children: preact.ComponentChildren}) {
    return (
        <div class="page device-test">
            <div class="page-head">
                <div>
                    <a class="back t-small" href="#/devices">
                        <Icon name="back" size={16} /> Devices
                    </a>
                    <h1>Test this device</h1>
                    <p class="lede">
                        {title}
                        {u ? ` · ${u.reportedModel ?? u.model}` : ""}. Studio can't set this device up yet. This test finds out how it behaves, so it can be
                        added: Studio asks it questions, listens while you press its buttons, and writes a report for you to read before it goes to GitHub. It
                        doesn't change any of the device's settings. About ten minutes, standing at the device.
                    </p>
                </div>
            </div>
            {children}
        </div>
    );
}

/** One press: what to do, listening while it is done, what arrived, and what the light did. */
function PressStep(p: {
    button: number;
    gesture: keyof typeof GESTURES;
    positions: number[];
    heard: Heard[] | null;
    listening: boolean;
    onListen: () => void;
    onSaw: (s: "nothing" | "light") => void;
    onSkip: () => void;
}) {
    const g = GESTURES[p.gesture];
    const [left, setLeft] = useState(0);
    useEffect(() => {
        if (!p.listening) return;
        const end = Date.now() + g.waitMs;
        setLeft(Math.ceil(g.waitMs / 1000));
        const t = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
        return () => clearInterval(t);
    }, [p.listening]);
    return (
        <div class="press-step" data-button={p.button} data-gesture={p.gesture}>
            <p class="press-what">
                <b>
                    Button {p.button}: {g.say}.
                </b>{" "}
                <span class="muted">
                    Position {p.positions.indexOf(p.button) + 1} of {p.positions.length} ({p.positions.join(", ")}).
                </span>
            </p>
            {p.listening ? (
                <p class="note press-listening" aria-live="polite">
                    <Icon name="clock" size={16} /> Listening: {g.say.toLowerCase()} now. {left} s left.
                </p>
            ) : p.heard ? (
                <>
                    <p class="small press-heard" aria-live="polite">
                        {p.heard.length ? `What arrived: ${heardWords(p.heard)}.` : "Nothing arrived from the device."}
                    </p>
                    <p class="small muted">What did the light do?</p>
                    <div class="test-actions">
                        <button type="button" class="btn press-nothing" onClick={() => p.onSaw("nothing")}>
                            Nothing happened
                        </button>
                        <button type="button" class="btn press-light" onClick={() => p.onSaw("light")}>
                            The light did something
                        </button>
                        <button type="button" class="btn" onClick={p.onListen}>
                            <Icon name="refresh" size={16} /> Try again
                        </button>
                    </div>
                </>
            ) : (
                <p class="small muted">
                    Press Start, then {g.say.toLowerCase()}. Studio listens for {g.waitMs / 1000} seconds.
                </p>
            )}
            <div class="test-actions">
                {!p.heard && (
                    <button type="button" class="btn primary press-start" disabled={p.listening} onClick={p.onListen}>
                        {p.listening ? "Listening…" : "Start"}
                    </button>
                )}
                <button type="button" class="btn press-skip" disabled={p.listening} onClick={p.onSkip}>
                    Skip button {p.button}
                </button>
            </div>
        </div>
    );
}

/** The report: its fields to read and change, Open on GitHub, Copy the rest when it is too long for the link, and Download. */
function ReportStep(p: {who: WhoItIs; fields: DeviceTestFields; onChange: (f: DeviceTestFields) => void; result: Parameters<typeof testFile>[0]}) {
    const f = p.fields;
    const set = (k: keyof DeviceTestFields) => (e: {currentTarget: HTMLInputElement | HTMLTextAreaElement}) => p.onChange({...f, [k]: e.currentTarget.value});
    // the person's own notes are cleaned too when the link is made: a room's name typed in is still taken out
    const sent = {...f, notes: cleanText(f.notes, p.who.names)};
    const {url, rest} = testLink(sent);
    const at = new Date().toISOString();
    const file = JSON.stringify(testFile(p.result, sent, at), null, 2);
    const copyRest = async () => {
        const copied = await copyText(rest);
        toast(copied ? "The rest is copied: paste it into the issue where it asks" : "Couldn't copy the rest", copied ? "ok" : "error");
    };
    return (
        <Card title="4. The report" class="test-report">
            <p class="small muted">
                Open on GitHub starts a Device test issue with what's below filled in; you need a GitHub account. Names of devices, areas, entities and people,
                IEEE and IP addresses and anything like a password have been taken out. Read it, and change or remove anything you'd rather not share: nothing
                is sent until you press Open on GitHub, and then only to GitHub.
            </p>
            <div class="test-fields">
                <label class="dialog-field">
                    <span>Model</span>
                    <input class="test-model" value={f.model} onInput={set("model")} />
                </label>
                <label class="dialog-field">
                    <span>Firmware</span>
                    <input class="test-firmware" value={f.firmware} onInput={set("firmware")} />
                </label>
                <label class="dialog-field">
                    <span>Versions</span>
                    <input class="test-versions" value={f.versions} onInput={set("versions")} />
                </label>
            </div>
            <label class="dialog-field">
                <span>What it answered</span>
                <textarea class="yaml-input t-code report-text test-answers-text" rows={10} spellcheck={false} value={f.answers} onInput={set("answers")} />
            </label>
            <label class="dialog-field">
                <span>What each press sent</span>
                <textarea class="yaml-input t-code report-text test-presses-text" rows={10} spellcheck={false} value={f.presses} onInput={set("presses")} />
            </label>
            <label class="dialog-field">
                <span>Anything else you noticed (what the LEDs did, how the light dimmed while held)</span>
                <textarea class="yaml-input test-notes" rows={3} value={f.notes} onInput={set("notes")} />
            </label>
            {rest && (
                <div class="note warn report-rest">
                    <Icon name="info" size={16} />
                    <span>
                        The report is longer than a GitHub link can carry: its end, {rest.split("\n").length} line{rest.includes("\n") ? "s" : ""}, isn't in it.
                        Copy the rest, and paste it into the issue where it asks.
                    </span>
                    <button type="button" class="btn small" onClick={copyRest}>
                        <Icon name="copy" size={16} /> Copy the rest
                    </button>
                </div>
            )}
            <div class="test-actions">
                <a class="btn test-download" href={`data:application/json;charset=utf-8,${encodeURIComponent(file)}`} download={testFileName(p.who.model, at)}>
                    <Icon name="download" size={16} /> Download
                </a>
                {/* a link, so nothing is sent until it is pressed, and the browser shows where it goes */}
                <a class="btn primary test-open" href={url} target="_blank" rel="noopener noreferrer">
                    Open on GitHub <Icon name="external" size={16} />
                </a>
            </div>
        </Card>
    );
}
