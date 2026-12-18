/**
 * api/report, for Report a problem: Studio's version, Home Assistant's, each Zigbee2MQTT instance's and the control4-z2m
 * release it runs, and the server's last warnings and errors (server-log.ts), cleaned of every name Home Assistant knows
 * (src/model/report-clean.ts). It answers the names too, and what replaced each, so the page cleans its own part the
 * same way; the page shows the person the report before anything goes anywhere (web/src/report-problem.tsx).
 */

import type {ReportLine, ServerReport} from "../model/problem-report";
import {cleanText, type KnownNames, nameTable} from "../model/report-clean";
import type {Overview} from "../model/z2m-status";
import type {HaSnapshot} from "./inventory";

/** Every name in `snap` a report must not show, by kind, each thing's names together (its id and what it is called). */
export function knownNames(snap: HaSnapshot): KnownNames {
    const friendly = (entity: string) => {
        const name = snap.states[entity]?.attributes?.friendly_name;
        return typeof name === "string" ? name : undefined;
    };
    const ids = [...new Set([...snap.entities.map((e) => e.entity_id), ...Object.keys(snap.states)])].sort();
    const registered = new Map(snap.entities.map((e) => [e.entity_id, e]));
    const isPerson = (e: string) => e.startsWith("person.");
    const namesOf = (e: string) => [e, friendly(e), registered.get(e)?.name];
    return {
        person: ids.filter(isPerson).map(namesOf),
        area: snap.areas.map((a) => [a.name, a.area_id]),
        device: snap.devices.map((d) => [d.name_by_user, d.name]),
        entity: ids.filter((e) => !isPerson(e)).map(namesOf),
    };
}

/** What api/report answers. `zigbee2mqtt` is the Zigbee2MQTT page's overview, when there is one. */
export function serverReport(facts: {
    studio: string;
    mode: ServerReport["mode"];
    homeAssistant: string | undefined;
    snap: HaSnapshot | undefined;
    zigbee2mqtt: Overview | undefined;
    log: ReportLine[];
}): ServerReport {
    const names = facts.snap ? nameTable(knownNames(facts.snap)) : [];
    return {
        studio: facts.studio,
        mode: facts.mode,
        homeAssistant: facts.homeAssistant ?? null,
        zigbee2mqtt: (facts.zigbee2mqtt?.instances ?? []).map((i) => ({zigbee2mqtt: i.z2mVersion ?? null, control4z2m: i.version ?? null})),
        log: facts.log.map((l) => ({...l, text: cleanText(l.text, names)})),
        names,
    };
}
