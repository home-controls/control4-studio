// Report a problem: the report Studio would file, for the person to read and change first, and Open on GitHub, which
// opens the bug report form with it filled in (src/model/problem-report.ts). Names of devices, areas, entities and people,
// IEEE and IP addresses and anything like a secret are taken out before it is shown (src/model/report-clean.ts), by the
// server for its log and here, with the server's names, for the page's part. Nothing leaves the page until Open on
// GitHub is pressed, and then only to GitHub, as a link the browser opens.
//
// It opens from the header, from a page that couldn't be drawn (PageError.tsx) and from a save that failed. The page's
// own recent errors are kept here for it (noteError).
import {signal} from "@preact/signals";
import {createPortal} from "preact/compat";
import {useEffect, useState} from "preact/hooks";
import {issueLink, type PageFacts, type ReportLine, reportText, type ServerReport, versionsLine} from "../../src/model/problem-report";
import {cleanText} from "../../src/model/report-clean";
import {details, devices, loadReport, meta, remotes} from "./api";
import {Icon} from "./kit/icons";
import {route} from "./kit/route";
import {toast} from "./kit/toast";
import {copyText, KV} from "./kit/ui";

/** How many of the page's own errors are kept for a report: the newest. */
const PAGE_ERRORS = 20;
/** How many lines of an error's stack go with it. */
const STACK_LINES = 4;
const pageErrors: ReportLine[] = [];

/** An error as a report has it: its name and message, and the start of its stack, which says where in the page it was. */
function described(e: unknown): string {
    if (!(e instanceof Error)) return String(e ?? "Unknown error");
    const head = e.message ? `${e.name}: ${e.message}` : e.name;
    const frames = (e.stack ?? "")
        .split("\n")
        .filter((l) => /^\s+at /.test(l))
        .slice(0, STACK_LINES)
        // where the page's script is served from is the house's address: the file and the place in it are enough
        .map((l) => l.replace(/[a-z][\w+.-]*:\/\/[^\s)]*\/(?=assets\/)/gi, ""));
    return [head, ...frames].join("\n");
}

/** Keeps one of the page's errors for a report: an error that reached the window, or a page that couldn't be drawn. */
export function noteError(e: unknown): void {
    pageErrors.push({at: new Date().toISOString(), level: "error", text: described(e)});
    if (pageErrors.length > PAGE_ERRORS) pageErrors.shift();
}

/** The report while it is open: what failed, when it was opened from a failure. */
const opened = signal<{failed?: string} | null>(null);

/** Opens Report a problem; `failed` says what just failed (a save, a page that couldn't be drawn). */
export function openReport(failed?: string): void {
    opened.value = {failed};
}

/** Where the person is, and the model of the device or remote open. */
function whereNow(failed: string | undefined): PageFacts {
    const [page, id] = route.value;
    const errors = [...pageErrors];
    if (page === "device" && id) {
        const model = details.value[id]?.device.model ?? devices.value?.find((d) => d.id === id)?.model ?? null;
        return {page: "a device's page", model, failed, errors};
    }
    if (page === "remote" && id) return {page: "a remote's page", model: remotes.value.find((r) => r.id === id)?.model ?? null, failed, errors};
    if (page === "zigbee2mqtt") return {page: "the Zigbee2MQTT tab", model: null, failed, errors};
    return {page: "the device list", model: null, failed, errors};
}

/** Report a problem, when it is open (main.tsx draws it beside the whole page, so it opens even when the page failed). */
export function ReportDialog() {
    const o = opened.value;
    if (!o) return null;
    return (
        <ReportSheet
            failed={o.failed}
            onClose={() => {
                opened.value = null;
            }}
        />
    );
}

function ReportSheet({failed, onClose}: {failed?: string; onClose: () => void}) {
    /** What the server answered, or why it couldn't; null while it is asked. */
    const [server, setServer] = useState<ServerReport | {error: string} | null>(null);
    const [facts] = useState(() => whereNow(failed));
    const [what, setWhat] = useState("");
    const [text, setText] = useState("");
    useEffect(() => {
        const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    }, []);
    useEffect(() => {
        let gone = false;
        loadReport().then(
            (r) => !gone && setServer(r),
            (e: unknown) => !gone && setServer({error: e instanceof Error ? e.message : String(e)}),
        );
        return () => {
            gone = true;
        };
    }, []);
    useEffect(() => {
        if (!server) return;
        const names = "names" in server ? server.names : [];
        setText(reportText(server, facts));
        if (facts.failed) setWhat(cleanText(`${facts.failed}\n\nWhat I was doing: `, names));
    }, [server]);

    const known = server && "studio" in server ? server : undefined;
    const fields = {
        version: known?.studio ?? meta.value?.version ?? "",
        ha: known ? versionsLine(known) : "",
        device: facts.model ?? "",
        what,
        diagnostics: text,
    };
    const {url, rest} = issueLink(fields);
    const copyRest = async () => {
        const copied = await copyText(rest);
        toast(copied ? "The rest is copied: paste it into the issue where it asks" : "Couldn't copy the rest", copied ? "ok" : "error");
    };

    return createPortal(
        // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it (above); a click on the backdrop is a convenience
        // biome-ignore lint/a11y/noStaticElementInteractions: the backdrop, not a control
        <div class="palette-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <section class="dialog sheet report-sheet" role="dialog" aria-modal="true" aria-label="Report a problem" aria-busy={!server}>
                <div class="card-head">
                    <h2>Report a problem</h2>
                    <button type="button" class="icon-btn" aria-label="Close" onClick={onClose}>
                        <Icon name="x" size={18} />
                    </button>
                </div>
                <p class="small muted">
                    Open on GitHub starts an issue with what's below filled in; you need a GitHub account. Names of devices, areas, entities and people, IEEE
                    and IP addresses and anything like a password have been taken out. Read it, and change or remove anything you'd rather not share: nothing is
                    sent until you press Open on GitHub, and then only to GitHub.
                </p>
                <KV
                    rows={[
                        ["Control4 Studio", fields.version || "unknown"],
                        ["Versions", fields.ha || (server ? "unknown" : "…")],
                        ...(facts.model ? [["Device", facts.model] as [string, string]] : []),
                    ]}
                />
                <label class="dialog-field">
                    <span>What happened, and what you expected</span>
                    <textarea class="yaml-input report-what" rows={3} value={what} onInput={(e) => setWhat(e.currentTarget.value)} />
                </label>
                <label class="dialog-field">
                    <span>Diagnostics</span>
                    <textarea
                        class="yaml-input t-code report-text"
                        rows={14}
                        spellcheck={false}
                        value={server ? text : "Gathering the report…"}
                        disabled={!server}
                        onInput={(e) => setText(e.currentTarget.value)}
                    />
                </label>
                {rest && (
                    <div class="note warn report-rest">
                        <Icon name="info" size={16} />
                        <span>
                            The report is longer than a GitHub link can carry: its end, {rest.split("\n").length} line{rest.includes("\n") ? "s" : ""}, isn't in
                            it. Copy the rest, and paste it into the issue where it asks.
                        </span>
                        <button type="button" class="btn small" onClick={copyRest}>
                            <Icon name="copy" size={16} /> Copy the rest
                        </button>
                    </div>
                )}
                <div class="dialog-btns">
                    <button type="button" class="btn" onClick={onClose}>
                        Cancel
                    </button>
                    {/* a link, so nothing is sent until it is pressed, and the browser shows where it goes */}
                    <a
                        class={`btn primary report-open${server ? "" : " disabled"}`}
                        href={server ? url : undefined}
                        aria-disabled={!server}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Open on GitHub <Icon name="external" size={16} />
                    </a>
                </div>
            </section>
        </div>,
        document.body,
    );
}
