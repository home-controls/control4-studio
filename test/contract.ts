/**
 * What the blueprints and packages may rely on from control4-z2m: its Home Assistant contract
 * (contract/control4-z2m.json, a copy of its contract/home-assistant.json at the version
 * contract/control4-z2m.source.json names; tools/sync-contract.mjs moves it). The tests read the
 * extension's names, models and events from here, never from its code.
 */

import fs from "node:fs";
import path from "node:path";

interface ContractModel {
    model: string;
    family: string;
    /** Every model string the device may report. */
    aliases: string[];
    description: string;
    /** Each value of the model's `action` expose -> the command it is published with. */
    actions: Record<string, string>;
    /** Each of those commands -> its type on the device's Control4 events entity. */
    eventTypes: Record<string, string>;
}

/** What a step of a recorded remote run does: a remote sends a frame, or the extension is asked to show a list. */
export type RemoteAction = {ieee: string; frame: string} | {ieee: string; showList: {title: string; items: string[]; tag?: string}};

/** One step of a recorded remote run. */
export type RemoteStep = RemoteAction & {
    /** What the step made the extension publish on the shared event topic. */
    published: Record<string, unknown>[];
};

interface Contract {
    sharedTopic: string;
    gestures: Record<string, string>;
    tapWindow: {defaultMs: number; minMs: number; maxMs: number; option: string};
    buttons: {paddle: Record<string, string>; fan: Record<string, string>; outlet: Record<string, string>};
    models: ContractModel[];
    setKeys: {common: string[]; families: Record<string, string[]>};
    problems: string[];
    events: Record<string, unknown>[];
    remoteRuns: Record<string, RemoteStep[]>;
}

const CONTRACT = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "contract", "control4-z2m.json"), "utf8")) as Contract;

/** The extension's base topic for its own topics (control4/<ieee>/event, control4/<ieee>/set). */
export const SHARED_TOPIC = CONTRACT.sharedTopic;

/** Each button gesture -> the ZHA command name events carry. */
export const GESTURES = CONTRACT.gestures as {
    readonly press: string;
    readonly release: string;
    readonly single: string;
    readonly double: string;
    readonly triple: string;
    readonly quadruple: string;
    readonly hold: string;
    readonly hold_release: string;
    readonly fast_single: string;
    readonly fast_double: string;
    readonly fast_triple: string;
    readonly fast_quadruple: string;
    readonly tap_known: string;
};

export const DEFAULT_TAP_WINDOW_MS = CONTRACT.tapWindow.defaultMs;
export const MIN_TAP_WINDOW_MS = CONTRACT.tapWindow.minMs;
export const MAX_TAP_WINDOW_MS = CONTRACT.tapWindow.maxMs;
/** The device option giving a device its own tap window, in seconds. */
export const TAP_WINDOW_OPTION = CONTRACT.tapWindow.option;

/** A paddle's button ids as its events name them: 0 and 1 are the top half. */
export const PADDLE_BUTTONS = CONTRACT.buttons.paddle;
/** The fan's button ids, top (high) to bottom (off). */
export const FAN_BUTTONS = CONTRACT.buttons.fan;
/** The outlet's button ids: the outlet index. */
export const OUTLET_BUTTONS = CONTRACT.buttons.outlet;

/** Every model the converter defines. */
export const MODELS: readonly ContractModel[] = CONTRACT.models;

/** The model a reported model string belongs to, as the converter matches it (exactly, else ignoring case). */
export function modelInfo(model: string | undefined | null): ContractModel | undefined {
    if (!model) return undefined;
    const text = model.trim();
    return MODELS.find((m) => m.aliases.includes(text)) ?? MODELS.find((m) => m.aliases.some((a) => a.toLowerCase() === text.toLowerCase()));
}

function known(model: string): ContractModel {
    const info = modelInfo(model);
    if (!info) throw new Error(`contract: '${model}' is no model control4-z2m defines`);
    return info;
}

/** The values of a model's `action` expose (for a KC120277 not yet known: every button). */
export function actionsOf(model: string): string[] {
    return Object.keys(known(model).actions);
}

/** The command a model publishes an action with. */
export function commandOf(model: string, action: string): string {
    const command = known(model).actions[action];
    if (command === undefined) throw new Error(`contract: ${model} has no action '${action}'`);
    return command;
}

/** The type a command has on a model's Control4 events entity. */
export function eventTypeOf(model: string, command: string): string {
    const type = known(model).eventTypes[command];
    if (type === undefined) throw new Error(`contract: ${model} publishes no command '${command}'`);
    return type;
}

/** The event types a model's Control4 events entity declares, in the extension's order. */
export function declaredEventTypes(model: string): string[] {
    return [...new Set(Object.values(known(model).eventTypes))];
}

/** Every key some family's `/set` accepts, and the keys every device accepts. */
export const SET_KEYS: ReadonlySet<string> = new Set([...CONTRACT.setKeys.common, ...Object.values(CONTRACT.setKeys.families).flat()]);

/** Every problem code the extension's status can report. */
export const PROBLEMS: readonly string[] = CONTRACT.problems;

/** Real payloads the extension published on control4/event. */
export const CONTRACT_EVENTS = CONTRACT.events;

/** Every field of those payloads, sorted. */
export const CONTRACT_FIELDS = [...new Set(CONTRACT_EVENTS.flatMap((e) => Object.keys(e)))].sort();

/** A recorded run on the remotes: its steps in order, each with what it made the extension publish. */
export function remoteRun(name: string): readonly RemoteStep[] {
    const run = CONTRACT.remoteRuns[name];
    if (!run) throw new Error(`contract: no remote run '${name}'`);
    return run;
}

/** An event as `head` (e.g. its gesture) plus the known-tap fields it carries: "tap_known #2", "fast_double known=true". */
export function showEvent(e: Record<string, unknown>, ...head: unknown[]): string {
    return [...head, e.tap_index === undefined ? "" : `#${e.tap_index}`, e.known_taps === undefined ? "" : `known=${e.known_taps}`].filter(Boolean).join(" ");
}
