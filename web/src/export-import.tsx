// At the foot of the device list, beside the blueprints' earlier copies: Export and import of what Studio keeps for
// itself (each device's finish and engravings, each automation's earlier versions; src/model/studio-export.ts), so it
// can be carried to the other add-on (stable and pre-release each keep their own) or to another Home Assistant.
//
// Export is a link to the file, which the browser saves; where it can't (some phone apps' web views), the same text can
// be shown and copied. Import takes a file, or that text pasted: the server says what it would change, the card lists
// it, and nothing is changed until Import is pressed.
import {useState} from "preact/hooks";
import {IMPORT_MAX_BYTES, type ImportItem, type ImportSummary, type MissingItem} from "../../src/model/studio-export";
import {details, loadAll} from "./api";
import {toast} from "./kit/toast";
import {copyText} from "./kit/ui";

/** The export's name as a file, with the day as the file itself says it (the server names it the same, for a browser that goes by that). */
const fileName = () => `control4-studio-export-${new Date().toISOString().slice(0, 10)}.json`;

const megabytes = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The export, as text. */
async function exportText(): Promise<string> {
    const res = await fetch("api/export", {cache: "no-store"});
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
    return res.text();
}

/** A file's text as the import sends it: JSON without its indentation, which is a third of an export; anything else as it is. */
function compact(text: string): string {
    try {
        return JSON.stringify(JSON.parse(text));
    } catch {
        return text;
    }
}

/** Asks the server what importing `text` would change, or with `apply` to import it. */
async function importText(text: string, replace: boolean, apply: boolean): Promise<{ok: true; summary: ImportSummary} | {ok: false; error: string}> {
    const body = JSON.stringify({text: compact(text), replace, apply});
    const size = new Blob([body]).size;
    const tooLarge = `This file is too large for Studio to read: ${megabytes(size)}, and it reads up to ${megabytes(IMPORT_MAX_BYTES)}. Nothing was changed.`;
    if (size > IMPORT_MAX_BYTES) return {ok: false, error: tooLarge};
    try {
        const res = await fetch("api/import", {method: "POST", headers: {"Content-Type": "application/json", "X-C4S": "1"}, body});
        const answer = await res.json().catch(() => ({}));
        if (res.ok) return {ok: true, summary: answer.summary as ImportSummary};
        return {ok: false, error: res.status === 413 ? tooLarge : (answer.error ?? `HTTP ${res.status}`)};
    } catch (e) {
        return {ok: false, error: `Studio's server didn't answer (${(e as Error).message}). Nothing was changed.`};
    }
}

const KIND = {device: "", remote: "remote", alert: "LED alert"} as const;
const changed = (c: string) => c === "set" || c === "replace";

/** What an import does with one device, remote or alert, in words; none when it changes nothing and has nothing to say. */
function linesOf(i: ImportItem): string[] {
    const lines: string[] = [];
    const f = i.finish;
    if (f?.change === "set") lines.push(`Finish: ${f.to}`);
    if (f?.change === "replace") lines.push(`Finish: ${f.to}, in place of ${f.from}`);
    if (f?.change === "keep") lines.push(`Finish stays ${f.from} (the file has ${f.to})`);
    const set = i.engravings.filter((e) => e.change === "set");
    if (set.length) lines.push(`${set.length === 1 ? "Engraving" : "Engravings"} added: ${set.map((e) => `button ${e.button} “${e.to}”`).join(", ")}`);
    for (const e of i.engravings) {
        if (e.change === "replace") lines.push(`Button ${e.button}'s engraving: “${e.to}”, in place of “${e.from}”`);
        if (e.change === "keep") lines.push(`Button ${e.button}'s engraving stays “${e.from}” (the file has “${e.to}”)`);
    }
    const v = i.versions;
    if (v?.add)
        lines.push(
            `${count(v.add, "earlier version")} added${v.drop ? `; ${v.drop === 1 ? "the oldest one here makes" : `the ${v.drop} oldest here make`} room` : ""}`,
        );
    if (v?.unplaced)
        lines.push(`${count(v.unplaced, "earlier version")} left out: it has no automation here yet. Set it up and save it, then import the file again.`);
    return lines;
}

/** What the file has for something that isn't here. */
function carried(m: MissingItem): string {
    const parts = [m.finish ? "a finish" : "", m.engravings ? count(m.engravings, "engraving") : "", m.versions ? count(m.versions, "earlier version") : ""];
    return parts.filter(Boolean).join(", ");
}

/** What an import would change, before it does. */
function Preview({summary}: {summary: ImportSummary}) {
    const shown = summary.items.map((i) => ({i, lines: linesOf(i)})).filter((x) => x.lines.length);
    const unchanged = summary.items.length - shown.length;
    const keeps = summary.items.some((i) => i.finish?.change === "keep" || i.engravings.some((e) => e.change === "keep"));
    const from = [summary.studio ? `Control4 Studio ${summary.studio}` : "", summary.exported ? new Date(summary.exported).toLocaleString() : ""].filter(
        Boolean,
    );
    return (
        <div class="import-preview">
            {from.length > 0 && <p class="small muted">Exported from {from.join(", ")}.</p>}
            {shown.length > 0 && (
                <ul class="plain small import-items">
                    {shown.map(({i, lines}) => (
                        <li key={`${i.kind} ${i.id}`} data-changes={i.finish && changed(i.finish.change) ? "finish" : undefined}>
                            <b>{i.name}</b>
                            {KIND[i.kind] && <span class="muted">{KIND[i.kind]}</span>}
                            <ul class="move-list import-lines">
                                {lines.map((l) => (
                                    <li key={l}>{l}</li>
                                ))}
                            </ul>
                        </li>
                    ))}
                </ul>
            )}
            {unchanged > 0 && (
                <p class="small muted">
                    {shown.length
                        ? `${unchanged} more in the file ${unchanged === 1 ? "needs" : "need"} no change: what the file has for ${unchanged === 1 ? "it" : "them"} is here already.`
                        : "Everything the file has for this Home Assistant is here already."}
                </p>
            )}
            {keeps && <p class="small muted">Tick “Replace what is here” to take the file's finish or engraving where one stays.</p>}
            {summary.missing.length > 0 && (
                <>
                    <h4 class="t-label">Not in this Home Assistant, so left out</h4>
                    <ul class="move-list small import-missing">
                        {summary.missing.map((m) => (
                            <li key={`${m.kind} ${m.ieee ?? m.name}`}>
                                {m.name || "No name"}
                                {m.model || m.ieee ? ` (${[m.model, m.ieee].filter(Boolean).join(", ")})` : KIND[m.kind] ? ` (${KIND[m.kind]})` : ""}
                                {carried(m) ? `: ${carried(m)}` : ""}
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {summary.refused.length > 0 && (
                <>
                    <h4 class="t-label">In the file, but not something Studio keeps</h4>
                    <ul class="move-list small import-refused">
                        {summary.refused.map((r) => (
                            <li key={r}>{r}</li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}

export function ExportImport() {
    const [text, setText] = useState<string | null>(null);
    const [pasting, setPasting] = useState(false);
    const [pasted, setPasted] = useState("");
    /** The file as it was read, by what it was called: asked about again when Replace changes, and sent again to import it. */
    const [file, setFile] = useState<{name: string; text: string} | null>(null);
    const [replace, setReplace] = useState(false);
    const [summary, setSummary] = useState<ImportSummary | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const showText = async () => {
        if (text !== null) return setText(null);
        try {
            setText(await exportText());
        } catch (e) {
            toast(`Studio couldn't read the export: ${(e as Error).message}`, "error");
        }
    };

    /** Asks what importing a file would change, and shows it. */
    const look = async (f: {name: string; text: string}, withReplace: boolean) => {
        setBusy(true);
        setDone(null);
        const r = await importText(f.text, withReplace, false);
        setBusy(false);
        setFile(r.ok ? f : null);
        setSummary(r.ok ? r.summary : null);
        setError(r.ok ? null : r.error);
    };

    const choose = async (input: HTMLInputElement) => {
        const chosen = input.files?.[0];
        if (!chosen) return;
        // a file far past the limit isn't read into the page at all
        if (chosen.size > 2 * IMPORT_MAX_BYTES) {
            setFile(null);
            setSummary(null);
            setError(
                `This file is too large for Studio to read: ${megabytes(chosen.size)}, and it reads up to ${megabytes(IMPORT_MAX_BYTES)}. Nothing was changed.`,
            );
        } else await look({name: chosen.name, text: await chosen.text()}, replace);
        // the same file can be chosen again
        input.value = "";
    };

    const apply = async () => {
        if (!file) return;
        setBusy(true);
        const r = await importText(file.text, replace, true);
        setBusy(false);
        if (!r.ok) return setError(r.error);
        const said = `Imported ${count(r.summary.changes, "change")} from ${file.name}.`;
        setFile(null);
        setSummary(null);
        setError(null);
        setDone(said);
        toast(said);
        // the list and each device's page draw the looks again
        details.value = {};
        loadAll();
    };

    const cancel = () => {
        setFile(null);
        setSummary(null);
        setError(null);
    };

    return (
        <details class="card setting-group export-import">
            <summary class="t-subhead">
                <span>Export and import</span>
            </summary>
            <p class="small muted">
                Studio keeps each device's finish and engravings, and the earlier versions of each automation, in this add-on. Export saves them to a file, and
                Import reads one back: after you switch between the stable and pre-release add-ons, or move to another Home Assistant. The automations
                themselves are Home Assistant's: its own backup covers them.
            </p>

            <section>
                <h3 class="t-label">Export</h3>
                <div class="export-row">
                    <a class="btn small" href="api/export" download={fileName()}>
                        Export to a file
                    </a>
                    <button type="button" class="link-btn" aria-expanded={text !== null} onClick={showText}>
                        {text === null ? "Show it as text instead" : "Hide the text"}
                    </button>
                </div>
                {text !== null && (
                    <div class="export-text">
                        <p class="small muted">If no file was saved, copy this text and keep it in a file. Import takes it pasted, too.</p>
                        <textarea class="yaml-input t-code" readOnly rows={8} spellcheck={false} value={text} aria-label="The export, as text" />
                        <button
                            type="button"
                            class="btn small"
                            onClick={async () => toast((await copyText(text)) ? "Copied" : "Couldn't copy: select the text and copy it", "info")}
                        >
                            Copy
                        </button>
                    </div>
                )}
            </section>

            <section>
                <h3 class="t-label">Import</h3>
                <p class="small muted">
                    Import a file only if you know where it came from: an earlier version in it can be loaded into the editor like one of your own, with the
                    actions it holds.
                </p>
                <div class="export-row">
                    <label class="import-file small">
                        <span>A file Studio exported</span>
                        <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => choose(e.currentTarget)} />
                    </label>
                    <button type="button" class="link-btn" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>
                        {pasting ? "Hide the text box" : "Paste its text instead"}
                    </button>
                </div>
                {pasting && (
                    <div class="export-text">
                        <textarea
                            class="yaml-input t-code"
                            rows={6}
                            spellcheck={false}
                            value={pasted}
                            placeholder="Paste an export's text here"
                            aria-label="An export, as text"
                            onInput={(e) => setPasted(e.currentTarget.value)}
                        />
                        <button
                            type="button"
                            class="btn small"
                            disabled={busy || !pasted.trim()}
                            onClick={() => look({name: "the pasted text", text: pasted}, replace)}
                        >
                            Read it
                        </button>
                    </div>
                )}
                <label class="check import-replace">
                    <input
                        type="checkbox"
                        checked={replace}
                        disabled={busy}
                        onChange={(e) => {
                            const on = e.currentTarget.checked;
                            setReplace(on);
                            if (file) look(file, on);
                        }}
                    />
                    <span>
                        <b>Replace what is here.</b> A finish or an engraving in the file takes the place of a different one here. Without this, the file only
                        fills what is empty. Nothing here is ever removed, and earlier versions are only added.
                    </span>
                </label>
                <div aria-live="polite">
                    {error && <p class="small field-error import-error">{error}</p>}
                    {done && <p class="small import-done">{done}</p>}
                    {summary && file && (
                        <>
                            <h4 class="t-label">What importing {file.name} changes</h4>
                            <Preview summary={summary} />
                            <div class="export-row">
                                <button type="button" class="btn primary small" disabled={busy || summary.changes === 0} onClick={apply}>
                                    {summary.changes ? `Import ${count(summary.changes, "change")}` : "Nothing to import"}
                                </button>
                                <button type="button" class="btn small" disabled={busy} onClick={cancel}>
                                    {summary.changes ? "Cancel" : "Close"}
                                </button>
                                {summary.changes > 0 && <span class="small muted">Nothing is changed until you press Import.</span>}
                            </div>
                        </>
                    )}
                </div>
            </section>
        </details>
    );
}
