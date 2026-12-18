/**
 * The server's warnings and errors: each is written to the add-on's log as before, and the last 200 are kept in memory
 * too, for Report a problem (api/report, report.ts). Nothing is kept on disk, and a restart starts with none.
 *
 * A warning is something that went wrong for one request or for a while (a request refused, the connection to Home
 * Assistant lost); an error is something Studio or Home Assistant failed at (an answer of 500 or more, a route that
 * threw). Lines that only say how things are (the server started, it read Home Assistant) are not kept.
 */

import type {ReportLine} from "../model/problem-report";

/** How many warnings and errors are kept: the newest. */
export const KEPT_LINES = 200;

/** Warnings and errors, the newest `max` of them. */
export interface RecentLog {
    add(level: ReportLine["level"], text: string): void;
    /** What is kept, oldest first. */
    lines(): ReportLine[];
}

export function recentLog(max = KEPT_LINES, now = () => new Date()): RecentLog {
    const kept: ReportLine[] = [];
    return {
        add(level, text) {
            kept.push({at: now().toISOString(), level, text});
            if (kept.length > max) kept.splice(0, kept.length - max);
        },
        lines: () => [...kept],
    };
}

/** The server's own. */
export const serverLog = recentLog();

/** Writes a warning to the add-on's log, and keeps it. */
export function logWarning(text: string): void {
    console.log(text);
    serverLog.add("warn", text);
}

/** Writes an error to the add-on's log (stderr), and keeps it. */
export function logError(text: string): void {
    console.error(text);
    serverLog.add("error", text);
}
