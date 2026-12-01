/**
 * What Getting started is told (src/model/getting-started.ts), from what the server already reads: the Zigbee2MQTT
 * page's overview (z2m-updater.ts), the blueprint check (blueprint-check.ts), and the device and remote lists
 * (inventory.ts, remotes.ts). It reads nothing of its own and changes nothing.
 */

import type {BlueprintStatus, StudioBlueprint} from "../model/blueprint-status";
import type {StartBlueprint, StartDevice, StartFacts} from "../model/getting-started";
import type {Overview} from "../model/z2m-status";
import {type HaSnapshot, listDevices} from "./inventory";
import {listRemotes} from "./remotes";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * A blueprint for the steps, from its check. A blueprint that can't be read is missing when Home Assistant knows of
 * none (`known`: it lists one, or an automation uses one); else Home Assistant has one Studio can't read.
 */
export function startBlueprint(status: BlueprintStatus, known: boolean): StartBlueprint {
    if (!status.readable) return {state: known ? "unread" : "missing"};
    if (status.same) return {state: "same"};
    const parts = [
        status.onlyBundled.length ? `lacks ${count(status.onlyBundled.length, "input")} Studio's has` : "",
        status.onlyInstalled.length ? `has ${count(status.onlyInstalled.length, "input")} Studio's doesn't` : "",
        status.changedDefaults.length ? `has ${count(status.changedDefaults.length, "other default")}` : "",
    ].filter(Boolean);
    const differs = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
    return {state: "differs", ...(differs ? {differs} : {})};
}

/** Every Control4 wall device and remote, as the steps need them: where it is, its events entity, whether it is set up. */
export function startDevices(snap: HaSnapshot): StartDevice[] {
    const of = (d: {id: string; name: string; ieee: string | null; eventsEntity: string | null; automation: unknown}, remote: boolean): StartDevice => ({
        id: d.id,
        name: d.name,
        remote,
        base: (d.ieee && snap.z2m[d.ieee]?.base) || null,
        events: d.eventsEntity !== null,
        setUp: d.automation !== null,
    });
    return [...listDevices(snap).map((d) => of(d, false)), ...listRemotes(snap).map((r) => of(r, true))];
}

/** The facts. `overview` is the Zigbee2MQTT page's; a server that was given no MQTT at all has none. */
export function startFacts(snap: HaSnapshot, overview: Overview | undefined, blueprints: Record<StudioBlueprint, StartBlueprint>): StartFacts {
    const o = overview;
    return {
        mqtt: !o ? {ok: false} : o.mqttError === undefined ? {ok: true} : {ok: false, why: o.mqttError},
        instances: (o?.instances ?? []).map((i) => ({base: i.base, externalJs: i.externalJs, version: i.version, problems: i.problems})),
        ...(o?.latest ? {latest: {tag: o.latest.tag, version: o.latest.version}} : {}),
        blueprints,
        devices: startDevices(snap),
        alerts: snap.ledAlerts.length,
    };
}
