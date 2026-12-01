/**
 * The add-on's view of the remotes, from one snapshot of Home Assistant: every SR250 and SR260, with its area, its
 * c4_remote automation (if any), the automations the older remote blueprints made for it, and its events entity; and
 * one remote in full for the editor. Pure, like inventory.ts.
 */

import {type DeviceHealth, healthProblems} from "../model/device-health";
import {type RemoteModel, type RemoteProfile, remoteProfileOf} from "../model/profiles";
import {type RemoteConfig, type RemoteRules, readRemoteConfig} from "../model/remote-config";
import {OLDER_ONLY} from "../model/remote-migration";
import {type ScreenLook, screenLook} from "../model/screen-preview";
import {healthOf} from "./health";
import {eventsEntityOf, type HaSnapshot, ieeeOf, NO_EVENTS, namedEntities, type RemoteAutomation, type RemoteBlueprint, remoteInputOf} from "./inventory";

/** An automation, as the remote list names it. */
export interface AutomationRef {
    id: string;
    entityId: string | null;
    alias: string;
    enabled: boolean;
}

/** One remote in the remote list. */
export interface RemoteSummary {
    id: string;
    name: string;
    area: string | null;
    model: RemoteModel;
    modelName: string;
    ieee: string | null;
    /** Its c4_remote automation, the one Studio edits. */
    automation: AutomationRef | null;
    /** The automations the older remote blueprints made for it, by blueprint. */
    older: (AutomationRef & {blueprint: RemoteBlueprint})[];
    /** Its Control4 events entity, which the remote blueprints hear its keys through. */
    eventsEntity: string | null;
    /** What stops c4_remote from working with it as it should, and what is wrong with the remote itself (offline, battery low), in plain words. */
    problems: string[];
    /** The remote itself: offline, last seen, link quality, battery, as far as Zigbee2MQTT says (device-health.ts). */
    health: DeviceHealth;
}

/** One remote in full: its summary, profile and c4_remote set-up, the entities that names, and its screen now. */
export interface RemoteDetail extends RemoteSummary {
    profile: RemoteProfile;
    /** Its c4_remote automation's inputs as the editor shows them; the blueprint's defaults when it has none. */
    config: RemoteConfig;
    /** Every entity its c4_remote automation names, with its friendly name and state. */
    entities: Record<string, {name: string; state: string; attributes: Record<string, unknown>}>;
    /** Each area's name by its id: what a room helper may name, for the page's screen preview. */
    areaNames: Record<string, string>;
    /** What its screen shows by day, from its saved automation and the states now. */
    screen: ScreenLook;
}

const refOf = (a: RemoteAutomation): AutomationRef => ({id: a.id, entityId: a.entity_id, alias: a.alias, enabled: a.enabled});

/** The remote automations that name a remote, by its device id. */
function automationsOf(snap: HaSnapshot, deviceId: string): RemoteAutomation[] {
    return snap.remoteAutomations.filter((a) => a.inputs[remoteInputOf(a.blueprint)] === deviceId);
}

/** Every remote c4_remote takes, sorted by area then name. */
export function listRemotes(snap: HaSnapshot): RemoteSummary[] {
    const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
    const out: RemoteSummary[] = [];
    for (const d of snap.devices) {
        const profile = remoteProfileOf(d.model_id);
        if (!profile) continue;
        const ieee = ieeeOf(d);
        const events = eventsEntityOf(snap, d.id, ieee);
        const all = automationsOf(snap, d.id);
        const mine = all.filter((a) => a.blueprint === "c4_remote");
        const older = all.filter((a) => a.blueprint !== "c4_remote");
        const olderNames = (list: RemoteAutomation[]) => [...new Set(list.map((a) => a.blueprint))].join(", ");
        const olderOn = older.filter((a) => a.enabled);
        const health = healthOf(snap, d.id);
        const problems: string[] = healthProblems(health);
        if (!events) problems.push(NO_EVENTS);
        if (mine.length > 1) problems.push(`${mine.length} c4_remote automations use this remote; its keys run each of them.`);
        if (mine.length && olderOn.length)
            problems.push(`Also set up with the older remote blueprints (${olderNames(olderOn)}): a key press runs both. Turn those automations off.`);
        else if (!mine.length && older.length)
            problems.push(`${OLDER_ONLY} (${olderNames(older)}). Studio edits c4_remote: open the remote and click Move to c4_remote.`);
        out.push({
            id: d.id,
            name: d.name_by_user || d.name || profile.name,
            area: (d.area_id && areas.get(d.area_id)) || null,
            model: profile.model,
            modelName: profile.name,
            ieee,
            automation: mine[0] ? refOf(mine[0]) : null,
            older: older.map((a) => ({...refOf(a), blueprint: a.blueprint})),
            eventsEntity: events,
            problems,
            health,
        });
    }
    const key = (s: RemoteSummary) => `${s.area ?? "￿"}\u0000${s.name}`.toLowerCase();
    return out.sort((x, y) => key(x).localeCompare(key(y)));
}

/** A remote's c4_remote inputs (or none: just the remote), the editor's model of them, and its screen by day. */
function setupOf(snap: HaSnapshot, summary: RemoteSummary, rules: RemoteRules) {
    const profile = remoteProfileOf(summary.model) as RemoteProfile;
    const inputs = snap.remoteAutomations.find((a) => a.id === summary.automation?.id)?.inputs ?? {remote: summary.id};
    const config = readRemoteConfig(inputs, rules);
    const areas = new Map(snap.areas.map((a) => [a.area_id, a.name]));
    const screen = screenLook({profile, settings: config.settings, states: snap.states, area: summary.area, areaName: (id) => areas.get(id) ?? null});
    return {profile, inputs, config, screen};
}

/** What each remote's screen shows by day, from its saved automation and the states now: for the device list. */
export function remotePreviews(snap: HaSnapshot, rules: RemoteRules): Record<string, {screen: ScreenLook}> {
    return Object.fromEntries(listRemotes(snap).map((r) => [r.id, {screen: setupOf(snap, r, rules).screen}]));
}

/** One remote in full, or undefined when it is not a remote c4_remote takes. */
export function remoteDetail(snap: HaSnapshot, id: string, rules: RemoteRules): RemoteDetail | undefined {
    const summary = listRemotes(snap).find((r) => r.id === id);
    if (!summary) return undefined;
    const {profile, inputs, config, screen} = setupOf(snap, summary, rules);
    const entities: RemoteDetail["entities"] = {};
    for (const e of namedEntities(inputs)) {
        const s = snap.states[e];
        if (s) entities[e] = {name: String(s.attributes?.friendly_name ?? e), state: s.state, attributes: s.attributes ?? {}};
    }
    return {...summary, profile, config, entities, areaNames: Object.fromEntries(snap.areas.map((a) => [a.area_id, a.name])), screen};
}
