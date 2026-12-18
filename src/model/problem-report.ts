/**
 * Report a problem: the report's text and the GitHub link that files it. The server answers what it knows on
 * api/report (src/server/report.ts), already cleaned; the page adds what it knows (where it is, the device open, its
 * own recent errors) and cleans the whole again with the same names (report-clean.ts), shows it, and builds the link
 * from what the person leaves in it (web/src/report-problem.tsx).
 *
 * The link opens the bug report form (.github/ISSUE_TEMPLATE/bug_report.yml) with its fields filled by their ids.
 * GitHub takes a link of about 8 KB: a report that is longer goes in the link up to a line that fits, with a last line
 * asking for the rest to be pasted, and the rest is handed back for the page's Copy the rest. formLink does the same for
 * any of the repository's issue forms: Test this device fills the Device test form with it (device-test.ts).
 */

import {cleanText, type NameTable} from "./report-clean";

/** One warning or error, from Studio's server or from the page. */
export interface ReportLine {
    /** When, as an ISO time. */
    at: string;
    level: "warn" | "error";
    text: string;
}

/** What the server answers on api/report. */
export interface ServerReport {
    /** Control4 Studio's version. */
    studio: string;
    mode: "live" | "demo" | "none";
    /** Home Assistant's version; null when Studio isn't connected to one, or doesn't know (the demo house). */
    homeAssistant: string | null;
    /** Each Zigbee2MQTT instance: its own version and the control4-z2m release it runs, each null when not known. */
    zigbee2mqtt: {zigbee2mqtt: string | null; control4z2m: string | null}[];
    /** The server's last warnings and errors, oldest first, cleaned. */
    log: ReportLine[];
    /**
     * The names the server replaced and what with, for the page to clean its own part the same way. Only for the page:
     * never part of the report.
     */
    names: NameTable;
}

/** What the page adds. */
export interface PageFacts {
    /** Where the person is: the device list, a device's page, a remote's page or the Zigbee2MQTT tab. */
    page: string;
    /** The model of the device or remote open, if one is. */
    model: string | null;
    /** What just failed, when the report was started from a failure (a save, a page that couldn't be drawn). */
    failed?: string;
    /** The page's own recent errors, oldest first. */
    errors: ReportLine[];
}

/** How many of the server's warnings and errors go in a report: the newest. */
export const REPORT_LOG_LINES = 50;
/** Where the bug report form is. */
export const NEW_ISSUE = "https://github.com/home-controls/control4-studio/issues/new";
/** The longest link GitHub is given: it refuses much past 8 KB. */
export const LINK_MAX = 8000;
/** The last line of a report cut to fit the link. */
export const PASTE_THE_REST = "[The rest didn't fit in the link: paste it here, from Copy the rest in Studio's Report a problem.]";

/** The versions line the form's `ha` field gets: Home Assistant's, then each Zigbee2MQTT's and its control4-z2m's. */
export function versionsLine(r: ServerReport): string {
    const ha = r.homeAssistant ? `Home Assistant ${r.homeAssistant}` : r.mode === "demo" ? "the demo house" : "Home Assistant unknown";
    const z = r.zigbee2mqtt.map((i) => `Zigbee2MQTT ${i.zigbee2mqtt ?? "unknown"}, control4-z2m ${i.control4z2m ?? "none"}`);
    return [ha, ...z].join("; ");
}

const line = (l: ReportLine) => `${l.at} ${l.level === "error" ? "error" : "warn "} ${l.text.replace(/\n/g, "\n    ")}`;

/**
 * The report's text: the versions, where the person is, what failed, the server's newest warnings and errors and the
 * page's, cleaned with the server's names. `server` is what api/report answered, or why it couldn't be read.
 */
export function reportText(server: ServerReport | {error: string}, page: PageFacts): string {
    const known = "studio" in server ? server : undefined;
    const out: string[] = [];
    if (known) out.push(`Control4 Studio ${known.studio} (${known.mode})`, versionsLine(known));
    else if ("error" in server) out.push(`Studio's server couldn't be asked: ${server.error}`);
    out.push(`Page: ${page.page}${page.model ? `, ${page.model}` : ""}`);
    if (page.failed) out.push(`What failed: ${page.failed}`);
    if (known) {
        const log = known.log.slice(-REPORT_LOG_LINES);
        out.push("", log.length ? `Studio's server, its last ${log.length} warnings and errors:` : "Studio's server: no warnings or errors.", ...log.map(line));
    }
    out.push("", page.errors.length ? `The page, its last ${page.errors.length} errors:` : "The page: no errors.", ...page.errors.map(line));
    return cleanText(out.join("\n"), known?.names);
}

/** The bug report form's fields, by their ids. */
export interface IssueFields {
    version: string;
    ha: string;
    device: string;
    what: string;
    diagnostics: string;
}

/**
 * One of this repository's issue forms, as a link fills it: the form's file in .github/ISSUE_TEMPLATE, the two fields a
 * link too long is cut in (the one cut first, then the one cut when even without the first the link is too long), and
 * the last line of a field cut to fit.
 */
export interface IssueForm<F extends Record<keyof F, string>> {
    template: string;
    cut: readonly [first: keyof F & string, then: keyof F & string];
    pasteTheRest: string;
}

/** The bug report form (.github/ISSUE_TEMPLATE/bug_report.yml), which Report a problem fills. */
export const BUG_REPORT: IssueForm<IssueFields> = {template: "bug_report.yml", cut: ["diagnostics", "what"], pasteTheRest: PASTE_THE_REST};

const linkOf = (template: string, f: Record<string, string>) => {
    const q = new URLSearchParams({template});
    for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
    return `${NEW_ISSUE}?${q}`;
};

/** The longest start of `text` (0 to text.length) for which `fits` holds, by halves. */
function longestStart(text: string, fits: (start: string) => boolean): number {
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (fits(text.slice(0, mid))) lo = mid;
        else hi = mid - 1;
    }
    return lo;
}

/**
 * The link that opens `form` with `fields` filled in, no longer than `max`, and what didn't fit in it (empty when
 * everything did). The form's first field to cut is cut at the end of a line where one fits, and ends with the form's
 * paste-the-rest line; when even without it the link is too long, the second is cut too, the first is left as only that
 * line, and the rest starts with what's left of the second, then the whole of the first.
 */
export function formLink<F extends Record<keyof F, string>>(form: IssueForm<F>, fields: F, max = LINK_MAX): {url: string; rest: string} {
    const [first, then] = form.cut;
    const whole = linkOf(form.template, fields);
    if (whole.length <= max) return {url: whole, rest: ""};
    const cut = (text: string, n: number) => {
        // at a line's end when one is in the second half of what fits
        const end = text.lastIndexOf("\n", n);
        return end > n / 2 ? end : n;
    };
    const withFirst = (d: string) => linkOf(form.template, {...fields, [first]: `${d}${d ? "\n" : ""}${form.pasteTheRest}`});
    const n = longestStart(fields[first], (d) => withFirst(d).length <= max);
    if (withFirst("").length <= max) {
        const at = cut(fields[first], n);
        return {url: withFirst(fields[first].slice(0, at)), rest: fields[first].slice(at).replace(/^\n/, "")};
    }
    // the second is too long on its own: it is cut, and all of the first goes in the rest
    const withThen = (w: string) => linkOf(form.template, {...fields, [then]: w, [first]: form.pasteTheRest});
    const at = cut(
        fields[then],
        longestStart(fields[then], (w) => withThen(w).length <= max),
    );
    const restOfThen = fields[then].slice(at).replace(/^\n/, "");
    return {url: withThen(fields[then].slice(0, at)), rest: [restOfThen, fields[first]].filter(Boolean).join("\n\n")};
}

/**
 * The link that opens the bug report form with `fields` filled in, no longer than `max`, and what didn't fit in it
 * (empty when everything did). The diagnostics are cut at the end of a line where one fits, and end with
 * PASTE_THE_REST; when even `what` is too long for the link, it is cut too, and the rest starts with what's left of it.
 */
export function issueLink(fields: IssueFields, max = LINK_MAX): {url: string; rest: string} {
    return formLink(BUG_REPORT, fields, max);
}
