// A device's own settings (src/model/device-settings.ts): the config entities Zigbee2MQTT exposes for it, in groups,
// each set in Home Assistant the moment it changes, with no Save. A setting c4_device writes itself is shown, not edited.
import {useState} from "preact/hooks";
import type {CatalogueInput} from "../../src/model/catalogue";
import {type DeviceSetting, optionLabel, SETTING_GROUPS, settingHelp} from "../../src/model/device-settings";
import {PALETTE} from "../../src/model/profiles";
import {liveStates, setSetting} from "./api";
import {SettingControl} from "./controls";
import {toast} from "./kit/toast";
import {Chip} from "./kit/ui";

/** A setting as the editor's controls take it (a blueprint input's shape): a toggle, a select or a number. */
function asInput(s: DeviceSetting, state: string): CatalogueInput {
    const options = s.options ?? [];
    return {
        key: s.entity,
        section: s.group,
        name: s.name,
        description: settingHelp(s.key) ?? "",
        default: undefined,
        selectorKind: s.kind === "switch" ? "boolean" : s.kind,
        selector:
            s.kind === "select"
                ? {options: (options.includes(state) ? options : [state, ...options]).map((o) => ({value: o, label: optionLabel(o)}))}
                : s.kind === "number"
                  ? {min: s.min, max: s.max, step: s.step, unit_of_measurement: s.unit}
                  : {},
    };
}

/** A state as its control takes it: a switch's on as true, a number's as a number. */
const controlValue = (s: DeviceSetting, state: string): unknown => (s.kind === "switch" ? state === "on" : s.kind === "number" ? Number(state) : state);

/** A state in words: "On", "Event only", "0.5 s". */
export function stateText(s: DeviceSetting, state: string | null): string {
    if (state === null) return "unavailable";
    if (s.kind === "switch") return state === "on" ? "On" : "Off";
    if (s.kind === "select") return optionLabel(state);
    return s.unit ? `${state} ${s.unit}` : state;
}

/** An LED colour's swatch, for a select whose options are colours. */
function Swatch({state}: {state: string}) {
    const hex = PALETTE[optionLabel(state).replace(/\b\w/g, (c) => c.toUpperCase())];
    if (!hex) return null;
    return <span class={`dot swatch${state === "off" ? " off" : ""}`} style={{background: state === "off" ? undefined : hex}} aria-hidden="true" />;
}

function SettingRow({id, s, onSet}: {id: string; s: DeviceSetting; onSet: () => void}) {
    const live = liveStates.value[s.entity]?.state;
    /** The value being set, shown until the device answers. */
    const [pending, setPending] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    /** Goes up when a set fails, so the control drops what was typed and shows the device's value again. */
    const [nonce, setNonce] = useState(0);
    const state = pending ?? live ?? s.state;
    const set = async (value: unknown) => {
        if (typeof value !== "boolean" && typeof value !== "number" && typeof value !== "string") return;
        setPending(typeof value === "boolean" ? (value ? "on" : "off") : String(value));
        setError(null);
        const r = await setSetting(id, s.entity, value);
        setPending(null);
        if (!r.ok) {
            setError(r.error);
            setNonce((n) => n + 1);
            toast(r.error, "error");
            return;
        }
        if (r.confirmed) toast(`${s.name}: ${stateText(s, r.state)}`, "ok");
        else toast(`${s.name}: sent, but the device hasn't reported it yet (it shows ${stateText(s, r.state)})`, "warn", 6000);
        onSet();
    };
    const help = settingHelp(s.key);
    return (
        <div class={`edit-row setting device-setting${pending !== null ? " busy" : ""}`}>
            <div class="edit-label t-small" title={help}>
                {s.name}
            </div>
            <div class="edit-value">
                {state === null ? (
                    <span class="muted t-small">Unavailable: the device isn't reporting it</span>
                ) : s.setBy ? (
                    <>
                        <span class="setting-now">
                            {s.kind === "select" && <Swatch state={state} />}
                            {stateText(s, state)}
                        </span>
                        <span class="muted t-small">{s.setBy}</span>
                    </>
                ) : (
                    <span class="setting-control" key={`${state}:${nonce}`}>
                        {s.kind === "select" && <Swatch state={state} />}
                        <SettingControl input={asInput(s, state)} value={controlValue(s, state)} onChange={set} />
                    </span>
                )}
                {error && <span class="field-error t-small">{error}</span>}
            </div>
        </div>
    );
}

/**
 * The device's own settings, one card per group (Paddle and load, Dimming, LEDs, Timing, Other), drawn from what
 * Zigbee2MQTT exposes. Nothing when it exposes none (a fan controller, an outlet). `onSet` reads the page again after a
 * change: what a paddle drives follows its setting.
 */
export function DeviceSettings({id, settings, onSet}: {id: string; settings: readonly DeviceSetting[]; onSet: () => void}) {
    if (settings.length === 0) return null;
    return (
        <>
            <h2 class="section-title">Device settings</h2>
            <p class="section-lede small muted">
                The device's own settings, as Zigbee2MQTT has them. Each change is made on the device at once, through Home Assistant: there is nothing to save.
            </p>
            <div class="settings device-settings">
                {SETTING_GROUPS.map((g) => {
                    const mine = settings.filter((s) => s.group === g.key);
                    if (mine.length === 0) return null;
                    const byAutomation = mine.filter((s) => s.setBy).length;
                    return (
                        <details class="card setting-group" key={g.key}>
                            <summary class="t-subhead">
                                <span>{g.name}</span>
                                <Chip tone="muted">{mine.length}</Chip>
                                {byAutomation > 0 && (
                                    <Chip tone="info" title="Its automation writes these: change them in Automation settings">
                                        {byAutomation} by the automation
                                    </Chip>
                                )}
                            </summary>
                            {mine.map((s) => (
                                <SettingRow key={s.entity} id={id} s={s} onSet={onSet} />
                            ))}
                        </details>
                    );
                })}
            </div>
        </>
    );
}
