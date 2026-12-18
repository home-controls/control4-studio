/**
 * How the server answers a request, and what it writes in the add-on's log when one fails: kept apart from main.ts so
 * both are tested without starting the server.
 *
 * Every answer of 400 or more is one line in the log: the method, the path (never its query), the status and what the
 * request was told. Nothing of a request's body or headers is logged. An error a route throws is logged as it is
 * answered: 502, as Home Assistant failing has always been, with the stack when it is not one of Studio's own messages.
 * A body over the limit answers 413; one that isn't JSON, or an address that can't be read, answers 400. Each line is
 * kept for Report a problem too (server-log.ts): under 500 as a warning, else as an error.
 */

import type http from "node:http";
import {gzipSync} from "node:zlib";

import {logWarning, serverLog} from "./server-log";

/** The largest request body the server reads: a device's set-up is a few kilobytes. */
export const MAX_BODY = 1_000_000;

/**
 * A request the server won't take, and the status that says so: 413 for a body over the limit, 400 for one that isn't
 * JSON or an address that can't be read.
 */
export class RequestError extends Error {
    readonly status: 400 | 413;
    constructor(status: 400 | 413, message: string) {
        super(message);
        this.name = "RequestError";
        this.status = status;
    }
}

const takesGzip = (req: http.IncomingMessage) => /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));

/** Sends a body, gzipped when it is worth it and the browser takes it. */
export function sendBody(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    status: number,
    type: string,
    body: Buffer | string,
    cache: string,
    headers: Record<string, string> = {},
) {
    const raw = typeof body === "string" ? Buffer.from(body) : body;
    const gz = raw.length > 1024 && takesGzip(req) && !type.startsWith("image/png") && !type.startsWith("font/");
    res.writeHead(status, {"Content-Type": type, "Cache-Control": cache, Vary: "Accept-Encoding", ...(gz ? {"Content-Encoding": "gzip"} : {}), ...headers});
    res.end(gz ? gzipSync(raw) : raw);
}

/**
 * Answers with JSON for a person to keep: indented, and named as a file to save (`name`: letters, digits, `.`, `-` and
 * `_`), so a browser given the address saves it under that name.
 */
export function sendFile(req: http.IncomingMessage, res: http.ServerResponse, name: string, body: unknown) {
    const safe = name.replace(/[^\w.-]/g, "_");
    sendBody(req, res, 200, "application/json", `${JSON.stringify(body, null, 2)}\n`, "no-store", {"Content-Disposition": `attachment; filename="${safe}"`});
}

const sendJson = (req: http.IncomingMessage, res: http.ServerResponse, status: number, body: unknown) =>
    sendBody(req, res, status, "application/json", typeof body === "string" ? body : JSON.stringify(body), "no-store");

/** How many lines of an error, with its stack, Report a problem keeps (server-log.ts). */
const STACK_LINES = 12;

/** Whether a thrown error is one of Studio's own messages (a plain Error: Home Assistant refused, not connected), so its stack says nothing more. */
const isOwnMessage = (e: unknown) => e instanceof Error && e.constructor === Error;

/**
 * Writes a request that failed to the add-on's log, as one line: `Control4 Studio: POST /api/z2m/update answered 400:
 * ...`. For an error that was thrown it says `failed`, and adds the stack (and its cause) unless the error is one of
 * Studio's own messages.
 */
export function logFailure(req: http.IncomingMessage, status: number, message: string, thrown?: unknown) {
    const path = (req.url ?? "/").split("?")[0];
    const line = `Control4 Studio: ${req.method ?? "GET"} ${path} ${thrown === undefined ? "answered" : "failed"} ${status}: ${message}`;
    if (status < 500) return logWarning(line);
    const more: string[] = [];
    if (thrown instanceof Error && !isOwnMessage(thrown)) {
        if (thrown.stack) more.push(thrown.stack);
        if (thrown.cause !== undefined) more.push(`  caused by: ${String(thrown.cause)}`);
    }
    for (const l of [line, ...more]) console.error(l);
    // Report a problem keeps it with the start of its stack
    serverLog.add("error", [line, ...more].join("\n").split("\n").slice(0, STACK_LINES).join("\n"));
}

/** The text of an answer that failed: its `error`, as every such answer has. */
const errorOf = (body: unknown) => String((body as {error?: unknown} | null)?.error ?? "");

/** Answers with JSON. An answer of 400 or more goes in the add-on's log too. */
export function send(req: http.IncomingMessage, res: http.ServerResponse, status: number, body: unknown) {
    if (status >= 400) logFailure(req, status, errorOf(body));
    sendJson(req, res, status, body);
}

/** Answers with plain text that says no (403, 404, 405), and writes it in the add-on's log. */
export function refuse(req: http.IncomingMessage, res: http.ServerResponse, status: number, text: string) {
    logFailure(req, status, text);
    sendBody(req, res, status, "text/plain", text, "no-store");
}

/**
 * Answers what a route threw, and writes it in the add-on's log: a RequestError's own status, else 502 (Home Assistant
 * failed, or Studio did). An answer already begun (the events stream) can only be ended.
 */
export function sendThrown(req: http.IncomingMessage, res: http.ServerResponse, e: unknown) {
    const status = e instanceof RequestError ? e.status : 502;
    const message = e instanceof Error ? e.message : String(e);
    logFailure(req, status, message, e instanceof RequestError ? undefined : e);
    if (res.headersSent) res.end();
    else sendJson(req, res, status, {error: message});
}

/** A part of a request's address as it was typed (`%20` is a space); one that can't be read rejects with a 400. */
export function decoded(part: string): string {
    try {
        return decodeURIComponent(part);
    } catch {
        throw new RequestError(400, "request address can't be read");
    }
}

/**
 * A request's body, as JSON. Past the limit it rejects with a 413 and reads on without keeping anything, so the answer
 * still reaches a browser that is sending; a body that isn't JSON rejects with a 400.
 */
export function readBody(req: http.IncomingMessage, max = MAX_BODY): Promise<unknown> {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => {
            if (size > max) return;
            size += c.length;
            if (size <= max) return void chunks.push(c);
            chunks.length = 0;
            reject(new RequestError(413, "request too large"));
        });
        req.on("end", () => {
            if (size > max) return;
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            } catch {
                reject(new RequestError(400, "request is not JSON"));
            }
        });
        req.on("error", reject);
    });
}
