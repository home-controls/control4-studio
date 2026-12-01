/**
 * What a device's buttons last did: its c4_device automation's runs, read from Home Assistant now (store.runs: its
 * `trace/list` and `trace/get`) and put in words (src/model/run-view.ts). Studio keeps none of it: Home Assistant has
 * the traces, the last few of each automation.
 */

import {type RecentRuns, runView, STORED_TRACES} from "../model/run-view";
import {type HaSnapshot, listDevices} from "./inventory";
import type {Store} from "./store";

export type RunsResult = ({ok: true} & RecentRuns) | {ok: false; status: 404 | 501; error: string};

/** A device's recent runs, newest first. A device with no c4_device automation has none. What Home Assistant refuses is thrown. */
export async function recentRuns(store: Store, snap: HaSnapshot, deviceId: string): Promise<RunsResult> {
    const device = listDevices(snap).find((d) => d.id === deviceId);
    if (!device) return {ok: false, status: 404, error: "No such Control4 device."};
    const automation = device.automation?.id ?? null;
    if (!automation) return {ok: true, automation, runs: [], kept: STORED_TRACES};
    if (!store.runs) return {ok: false, status: 501, error: "This server can't read an automation's runs."};
    const nameOf = (entity: string) => String(snap.states[entity]?.attributes?.friendly_name ?? entity);
    const stored = await store.runs(automation).catch((e: Error) => {
        throw new Error(`Home Assistant didn't give this automation's runs: ${e.message}`);
    });
    const runs = stored.map((r) => runView(r.summary, r.trace, nameOf)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return {ok: true, automation, runs, kept: STORED_TRACES};
}
