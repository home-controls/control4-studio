// One device-wide setting saved on every other device's c4_device automation, each the way its own page saves it: read
// now, only that input changed, saved with the stale check, and the version it replaced kept under Earlier versions.
import {useState} from "preact/hooks";
import type {CatalogueInput} from "../../src/model/catalogue";
import {devices, loadAll, loadDevice, saveDevice} from "./api";
import {hasDraft} from "./copy-set-up";
import {confirmIt} from "./kit/dialog";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {readOnly} from "./kit/ui";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What saving one setting on every device did. */
export interface EveryDeviceResult {
    /** The devices saved, by name. */
    saved: string[];
    /** How many already had the value. */
    already: number;
    /** The devices that weren't saved, and why. */
    failed: {name: string; error: string}[];
}

/**
 * Sets the device-wide input `key` to `value` on every device's c4_device automation but `except`'s, one after the other.
 * A device with no automation is left alone (saving would make one), and so is one whose automation already has it, or
 * with unsaved changes of its own kept in this browser.
 */
export async function saveOnEveryDevice(key: string, value: unknown, except: string): Promise<EveryDeviceResult> {
    const out: EveryDeviceResult = {saved: [], already: 0, failed: []};
    for (const d of devices.value ?? []) {
        if (d.id === except || !d.automation) continue;
        try {
            const r = await loadDevice(d.id);
            if (same(r.device.config.settings[key], value)) {
                out.already++;
                continue;
            }
            // saved, its automation would no longer be the one those changes were made from, and they'd be lost
            if (hasDraft(r)) {
                out.failed.push({name: d.name, error: "it has unsaved changes in this browser: save or discard them first"});
                continue;
            }
            const config = structuredClone(r.device.config);
            config.settings[key] = structuredClone(value);
            const s = await saveDevice(d.id, config, r.baseHash);
            if (s.ok) out.saved.push(d.name);
            else out.failed.push({name: d.name, error: s.error});
        } catch (e) {
            out.failed.push({name: d.name, error: (e as Error).message});
        }
    }
    await loadAll();
    return out;
}

/**
 * "Use on every device" for one device-wide setting: what this device has saved (`saved`) goes to every other device's
 * automation. While the page has it edited and not saved, it asks for a save first, so what spreads is what this
 * device does. `shown` is the value in words, for the confirmation.
 */
export function EveryDevice({id, input, value, saved, shown}: {id: string; input: CatalogueInput; value: unknown; saved: unknown; shown: string}) {
    const [busy, setBusy] = useState(false);
    const others = (devices.value ?? []).filter((d) => d.id !== id && d.automation).length;
    const unsaved = !same(value, saved);
    const run = async () => {
        const ok = await confirmIt({
            title: `${input.name}: ${shown}, on every device?`,
            body: `Each other device's c4_device automation (${others}) gets ${input.name} set to ${shown}, saved as it is in Home Assistant with only that changed. The version each save replaces is kept under Earlier versions.`,
            confirm: "Save on every device",
        });
        if (!ok) return;
        setBusy(true);
        const r = await saveOnEveryDevice(input.key, saved, id);
        setBusy(false);
        const done = `${input.name} saved on ${r.saved.length} device${r.saved.length === 1 ? "" : "s"}${r.already ? ` (${r.already} already had it)` : ""}`;
        if (r.failed.length) toast(`${done}. Not saved: ${r.failed.map((f) => `${f.name} (${f.error})`).join("; ")}`, "warn", 10_000);
        else toast(done, "ok");
    };
    return (
        <div class="row-action">
            <button
                type="button"
                class="btn small"
                disabled={busy || unsaved || others === 0 || readOnly.value}
                title={unsaved ? "Save this device first: what it saves is what every device gets" : undefined}
                onClick={run}
            >
                <Icon name="copy" size={14} />{" "}
                {busy ? "Saving on every device…" : unsaved ? "Save to use it on every device" : `Use on every device (${others})`}
            </button>
        </div>
    );
}
