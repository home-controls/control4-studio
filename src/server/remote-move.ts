/**
 * Moving a remote from the older remote blueprints to c4_remote: the plan the page shows (remote-migration.ts, over
 * this snapshot's automations), and the older blueprints' defaults it is made with. The save itself is saveRemote's,
 * which then turns the older automations off.
 */

import {readCatalogue} from "../model/catalogue";
import {type Inputs, type RemoteConfig, type RemoteRules, readRemoteConfig} from "../model/remote-config";
import {type LeftBehind, type OlderAutomation, type OlderRemoteBlueprint, planRemoteMove} from "../model/remote-migration";
import {type HaSnapshot, type RemoteAutomation, remoteInputOf} from "./inventory";
import {type AutomationRef, listRemotes} from "./remotes";

/** Reads an installed blueprint's text, by its path; undefined when it can't (store.ts's InstalledBlueprint). */
type InstalledBlueprint = (path: string) => Promise<string | undefined>;

/** What the page shows before a move: the c4_remote set-up it would save, what doesn't move, what changes. */
export interface MovePlan {
    config: RemoteConfig;
    left: LeftBehind[];
    changes: string[];
    /** The older automations it turns off once it is saved. */
    replaces: AutomationRef[];
}

/** A remote's older automations: every automation of an older remote blueprint that names it. */
export function olderAutomationsOf(snap: HaSnapshot, remoteId: string): RemoteAutomation[] {
    return snap.remoteAutomations.filter((a) => a.blueprint !== "c4_remote" && a.inputs[remoteInputOf(a.blueprint)] === remoteId);
}

/** A blueprint's input defaults, from its YAML text; undefined when it can't be read as a blueprint. */
function defaultsOf(yaml: string | undefined): Inputs | undefined {
    if (!yaml) return undefined;
    try {
        return Object.fromEntries([...readCatalogue(yaml).inputs.values()].filter((i) => i.default !== undefined).map((i) => [i.key, i.default]));
    } catch {
        return undefined;
    }
}

/**
 * The defaults of the older blueprints these automations use: Home Assistant's copy, as it fills in what an automation
 * leaves out; Studio's own copy when Home Assistant's can't be read.
 */
export async function olderDefaults(
    automations: RemoteAutomation[],
    installed: InstalledBlueprint,
    bundled: Partial<Record<OlderRemoteBlueprint, string>>,
): Promise<Partial<Record<OlderRemoteBlueprint, Inputs>>> {
    const out: Partial<Record<OlderRemoteBlueprint, Inputs>> = {};
    for (const a of automations) {
        const b = a.blueprint as OlderRemoteBlueprint;
        if (out[b]) continue;
        const d = defaultsOf(await installed(a.path).catch(() => undefined)) ?? defaultsOf(bundled[b]);
        if (d) out[b] = d;
    }
    return out;
}

/** The move of a remote, or why there is none to make. */
export function movePlan(
    snap: HaSnapshot,
    remoteId: string,
    rules: RemoteRules,
    defaults: Partial<Record<OlderRemoteBlueprint, Inputs>>,
): {ok: true; plan: MovePlan} | {ok: false; status: 404 | 409; error: string} {
    const remote = listRemotes(snap).find((r) => r.id === remoteId);
    if (!remote) return {ok: false, status: 404, error: "No such Control4 remote."};
    if (remote.automation) return {ok: false, status: 409, error: "This remote has a c4_remote automation already: edit that one."};
    const older = olderAutomationsOf(snap, remoteId);
    if (!older.length) return {ok: false, status: 409, error: "This remote has no automations of the older remote blueprints to move."};
    const automations: OlderAutomation[] = older.map((a) => ({
        id: a.id,
        entityId: a.entity_id,
        alias: a.alias,
        blueprint: a.blueprint as OlderRemoteBlueprint,
        enabled: a.enabled,
        inputs: a.inputs,
    }));
    const move = planRemoteMove({remote: remoteId, model: remote.model, automations, rules, defaults});
    const refs = new Map(older.map((a) => [a.id, {id: a.id, entityId: a.entity_id, alias: a.alias, enabled: a.enabled}]));
    return {
        ok: true,
        plan: {
            config: readRemoteConfig(move.inputs, rules),
            left: move.left,
            changes: move.changes,
            replaces: move.replaces.flatMap((id) => refs.get(id) ?? []),
        },
    };
}
