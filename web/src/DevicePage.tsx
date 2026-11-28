// One device, to edit: its drawing (Day / Night) showing the edits as they are made, the selected button's set-up,
// the device-wide settings, and Save, which writes its c4_device automation (a new one when it has none). Unsaved
// edits are kept in this browser until saved or discarded; earlier versions a save replaced can be loaded back.
import {useEffect, useMemo, useState} from "preact/hooks";
import type {Catalogue} from "../../src/model/catalogue";
import {type ButtonConfig, type DeviceConfig, readConfig, type SceneLight, sceneProblems, setScene} from "../../src/model/device-config";
import {type EntityState, ledLook} from "../../src/model/led-preview";
import {type CatalogueJson, catalogue, type DeviceDetail, entities, loadAll, loadBackups, loadDevice, loadEntities, meta, saveDevice} from "./api";
import {ActionEditor, ColourPicker, EntityPicker, nameOf as entityName, SceneEditor, SettingControl} from "./controls";
import {Drawing, type DrawnButton} from "./Drawing";
import {confirmIt} from "./kit/dialog";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {Card, Chip, Empty, Seg, Toggle} from "./kit/ui";

const MODE_WORD: Record<string, string> = {room_off: "Room off", room_master: "Room", scene: "Scene"};
/** What a button's Targets may be: the domains c4_device's Targets selector takes. */
const TARGET_DOMAINS = ["light", "switch", "fan", "input_boolean", "media_player", "humidifier", "siren", "remote"];

const draftKey = (id: string) => `c4s.draft.${id}`;

function caption(d: DeviceDetail, b: ButtonConfig, label: string): string {
    if (d.profile.kind !== "keypad") return label;
    if (MODE_WORD[b.mode]) return MODE_WORD[b.mode];
    if (b.targets.length) return entityName(b.targets[0]);
    return b.tap.kind === "none" ? "" : "Action";
}

/** The catalogue as the model takes it. */
const asCatalogue = (cat: CatalogueJson): Catalogue => ({inputs: new Map(Object.entries(cat.inputs)), sections: cat.sections});

/** A labelled row of the editor. */
function Row({label, help, children}: {label: string; help?: string; children: preact.ComponentChildren}) {
    return (
        <div class="edit-row">
            <div class="edit-label" title={help}>
                {label}
            </div>
            <div class="edit-value">{children}</div>
        </div>
    );
}

function ButtonEditor({
    d,
    draft,
    n,
    cat,
    edit,
}: {
    d: DeviceDetail;
    draft: DeviceConfig;
    n: number;
    cat: CatalogueJson;
    edit: (fn: (c: DeviceConfig) => DeviceConfig | undefined) => void;
}) {
    const b = draft.buttons[n - 1];
    const label = d.buttons[n - 1]?.label ?? `Button ${n}`;
    const modeInput = cat.inputs[`b${n}_mode`];
    const problems = sceneProblems(b);
    const setButton = (patch: Partial<ButtonConfig>) =>
        edit((c) => {
            Object.assign(c.buttons[n - 1], patch);
            return undefined;
        });
    const setMode = (mode: string) =>
        edit((c) => {
            const cur = c.buttons[n - 1];
            if (mode === "scene") {
                // the Scene starts from the Targets as they are now
                const lights: SceneLight[] = (cur.targets.length ? cur.targets : []).map((t) => {
                    const s = entities.value?.find((e) => e.entity_id === t);
                    return s?.state === "on"
                        ? {entity: t, state: "on", ...(typeof s.brightness === "number" ? {brightness_pct: Math.max(1, Math.round(s.brightness / 2.55))} : {})}
                        : {entity: t, state: "off"};
                });
                return setScene(c, n, cur.tap.kind === "scene" ? cur.tap.lights : lights);
            }
            // leaving Scene: its scene.apply would otherwise run as a custom Tap action
            if (cur.mode === "scene") cur.tap = {kind: "none"};
            cur.mode = mode;
            return undefined;
        });
    const options = ((modeInput?.selector.options ?? []) as {label: string; value: string}[]).map((o) => ({value: o.value, label: o.label}));
    return (
        <Card title={label}>
            {problems.length > 0 && (
                <div class="chips problems">
                    {problems.map((p) => (
                        <Chip tone="bad" icon="alert">
                            {p}
                        </Chip>
                    ))}
                </div>
            )}
            <Row label="Tap does">
                <select class="select wide" aria-label="Tap does" value={b.mode} onChange={(e) => setMode((e.target as HTMLSelectElement).value)}>
                    {options.map((o) => (
                        <option value={o.value}>{o.label}</option>
                    ))}
                </select>
            </Row>
            {b.mode === "scene" ? (
                <Row label="Scene" help="Each light's state and level. The Scene's lights are also its Targets, so the two always agree.">
                    <SceneEditor lights={b.tap.kind === "scene" ? b.tap.lights : []} onChange={(lights) => edit((c) => setScene(c, n, lights))} />
                </Row>
            ) : (
                <>
                    <Row label="Targets" help={cat.inputs[`b${n}_targets`]?.description}>
                        <EntityPicker value={b.targets} domains={TARGET_DOMAINS} onChange={(targets) => setButton({targets})} />
                    </Row>
                    <Row label="Tap action" help="Optional: runs on a tap instead of what Tap does.">
                        <ActionEditor action={b.tap} allowScene={false} onChange={(tap) => setButton({tap})} />
                    </Row>
                </>
            )}
            <Row label="Double tap">
                <ActionEditor action={b.double} onChange={(double) => setButton({double})} />
            </Row>
            <Row label="Triple tap">
                <ActionEditor action={b.triple} onChange={(triple) => setButton({triple})} />
            </Row>
            <Row label="Quadruple tap">
                <ActionEditor action={b.quad} onChange={(quad) => setButton({quad})} />
            </Row>
            <Row label="Hold to dim" help={cat.inputs[`b${n}_hold`]?.description}>
                <Toggle on={b.hold} onChange={(hold) => setButton({hold})} label="Hold to dim" />
            </Row>
            {d.profile.leds && (
                <>
                    <Row label="LED shows" help={cat.inputs[`b${n}_watch`]?.description}>
                        {b.mode === "room_off" || b.mode === "room_master" ? (
                            <span class="muted">Every button's targets and the Room extras</span>
                        ) : b.mode === "scene" ? (
                            <span class="muted">Whether the Scene is Active</span>
                        ) : null}
                        <EntityPicker value={b.watch} onChange={(watch) => setButton({watch})} placeholder="Its Targets (or pick entities to watch instead)" />
                    </Row>
                    <Row label="Day colours">
                        <span class="colours">
                            On <ColourPicker label="Day colour when on" value={b.on} onChange={(on) => setButton({on})} />
                            Off <ColourPicker label="Day colour when off" value={b.off} onChange={(off) => setButton({off})} />
                        </span>
                    </Row>
                    <Row label="Night colours">
                        <span class="colours">
                            On <ColourPicker label="Night colour when on" value={b.nightOn} onChange={(nightOn) => setButton({nightOn})} />
                            Off <ColourPicker label="Night colour when off" value={b.nightOff} onChange={(nightOff) => setButton({nightOff})} />
                        </span>
                    </Row>
                    <Row label="Other LEDs" help={cat.inputs[`b${n}_led`]?.description}>
                        <EntityPicker
                            value={b.led}
                            domains={["select"]}
                            onChange={(led) => setButton({led})}
                            placeholder="Its own LED (or pick colour selects)"
                        />
                    </Row>
                </>
            )}
        </Card>
    );
}

function Settings({draft, cat, edit}: {draft: DeviceConfig; cat: CatalogueJson; edit: (fn: (c: DeviceConfig) => DeviceConfig | undefined) => void}) {
    const sections = cat.sections.filter((s) => s.key && s.key !== "device_section" && !/^b\d_section$/.test(s.key));
    const room = cat.inputs.room_extra;
    return (
        <div class="masonry settings">
            {room && (
                <Card title="Room">
                    <Row label={room.name} help={room.description}>
                        <EntityPicker
                            value={draft.roomExtra}
                            onChange={(v) =>
                                edit((c) => {
                                    c.roomExtra = v;
                                    return undefined;
                                })
                            }
                        />
                    </Row>
                </Card>
            )}
            {sections.map((s) => (
                <Card title={s.name}>
                    {s.inputs.map((k) => {
                        const input = cat.inputs[k];
                        const v = draft.settings[k];
                        const changed = JSON.stringify(v) !== JSON.stringify(input.default);
                        return (
                            <div class={`edit-row setting${changed ? " changed" : ""}`}>
                                <div class="edit-label" title={input.description}>
                                    {input.name}
                                </div>
                                <div class="edit-value">
                                    <SettingControl
                                        input={input}
                                        value={v}
                                        onChange={(nv) =>
                                            edit((c) => {
                                                c.settings[k] = nv;
                                                return undefined;
                                            })
                                        }
                                    />
                                </div>
                            </div>
                        );
                    })}
                </Card>
            ))}
        </div>
    );
}

function Backups({id, cat, onLoad}: {id: string; cat: CatalogueJson; onLoad: (c: DeviceConfig) => void}) {
    const [list, setList] = useState<{at: string; inputs: Record<string, unknown>}[] | null>(null);
    useEffect(() => {
        loadBackups(id).then(setList, () => setList([]));
    }, [id]);
    if (!list?.length) return null;
    return (
        <Card title="Earlier versions">
            <p class="small muted">What each save replaced. Loading one puts it in the editor; nothing changes until you save.</p>
            <ul class="plain">
                {list.map((b) => (
                    <li>
                        <span>{new Date(b.at).toLocaleString()}</span>
                        <button type="button" class="btn small" onClick={() => onLoad(readConfig(b.inputs, asCatalogue(cat)))}>
                            Load into the editor
                        </button>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

export function DevicePage({id}: {id: string}) {
    const [loaded, setLoaded] = useState<{device: DeviceDetail; baseHash: string} | null>(null);
    const [draft, setDraft] = useState<DeviceConfig | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [restored, setRestored] = useState(false);
    const [selected, setSelected] = useState(1);
    const [nightChoice, setNight] = useState(false);

    const load = () =>
        loadDevice(id).then(
            (r) => {
                setLoaded(r);
                setSaveError(null);
                let start = r.device.config;
                try {
                    const kept = JSON.parse(localStorage.getItem(draftKey(id)) ?? "null") as {baseHash: string; config: DeviceConfig} | null;
                    if (kept && kept.baseHash === r.baseHash && JSON.stringify(kept.config) !== JSON.stringify(start)) {
                        start = kept.config;
                        setRestored(true);
                    } else setRestored(false);
                } catch {
                    /* no storage: no draft */
                }
                setDraft(structuredClone(start));
            },
            (e: Error) => setError(e.message),
        );
    useEffect(() => {
        setLoaded(null);
        setDraft(null);
        setError(null);
        setSelected(1);
        load();
        loadEntities();
    }, [id]);

    const dirty = useMemo(() => !!loaded && !!draft && JSON.stringify(draft) !== JSON.stringify(loaded.device.config), [loaded, draft]);
    useEffect(() => {
        if (!loaded || !draft) return;
        try {
            if (dirty) localStorage.setItem(draftKey(id), JSON.stringify({baseHash: loaded.baseHash, config: draft}));
            else localStorage.removeItem(draftKey(id));
        } catch {
            /* no storage */
        }
    }, [dirty, draft]);
    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (dirty) e.preventDefault();
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    const cat = catalogue.value;
    if (error) return <Empty>{error}</Empty>;
    if (!loaded || !draft || !cat) return <Empty>Loading…</Empty>;
    const d = loaded.device;

    const edit = (fn: (c: DeviceConfig) => DeviceConfig | undefined) =>
        setDraft((cur) => {
            if (!cur) return cur;
            const next = structuredClone(cur);
            return fn(next) ?? next;
        });
    const save = async () => {
        setSaving(true);
        setSaveError(null);
        const r = await saveDevice(id, draft, loaded.baseHash);
        setSaving(false);
        if (!r.ok) {
            setSaveError(r.error);
            return;
        }
        try {
            localStorage.removeItem(draftKey(id));
        } catch {
            /* fine */
        }
        toast(r.created ? "Saved: the automation is made and running" : "Saved", "ok");
        await load();
        loadAll();
    };
    const discard = async () => {
        if (await confirmIt({title: "Discard your changes?", body: "The device goes back to what Home Assistant has.", confirm: "Discard", danger: true}))
            setDraft(structuredClone(d.config));
    };

    // the drawing follows the edits, with the states Home Assistant reported
    const states: Record<string, EntityState> = Object.fromEntries(Object.entries(d.entities).map(([e, s]) => [e, {state: s.state, attributes: s.attributes}]));
    for (const e of entities.value ?? []) if (!states[e.entity_id]) states[e.entity_id] = {state: e.state, attributes: {brightness: e.brightness}};
    const night = nightChoice && d.profile.leds;
    const drawn: DrawnButton[] = d.buttons.map((v) => {
        const b = draft.buttons[v.number - 1];
        return {
            number: v.number,
            label: v.label,
            caption: caption(d, b, v.label),
            led: d.profile.leds ? ledLook(b, draft, states, night) : null,
            problem: sceneProblems(b).length > 0,
        };
    });
    const s = draft.settings;
    const nightOff = night && s.night_enabled !== true;
    const backlight =
        d.model === "C4-KC120277"
            ? Number(night && s.night_enabled === true && s.night_backlight === true ? s.night_backlight_level : s.day_backlight_level)
            : null;

    return (
        <div class="page editing">
            <div class="page-head">
                <div>
                    <a class="back" href="#/devices">
                        <Icon name="back" size={16} /> Devices
                    </a>
                    <h1>{d.name}</h1>
                    <p class="lede">
                        {d.modelName} · {d.model}
                        {d.area ? ` · ${d.area}` : ""}
                    </p>
                </div>
                <div class="toolbar">
                    {d.automation && meta.value?.mode === "live" && (
                        <a class="btn" href={`/config/automation/edit/${encodeURIComponent(d.automation.id)}`} target="_top">
                            <Icon name="external" size={16} /> Open in Home Assistant
                        </a>
                    )}
                </div>
            </div>
            <div class="chips head-chips">
                {d.automation ? (
                    <Chip tone={d.automation.enabled ? "ok" : "warn"}>
                        {d.automation.alias}
                        {d.automation.enabled ? "" : " (turned off)"}
                    </Chip>
                ) : (
                    <Chip tone="muted">Not set up yet: Save makes its automation</Chip>
                )}
                {d.problems.map((p) => (
                    <Chip tone="bad" icon="alert">
                        {p}
                    </Chip>
                ))}
                {restored && dirty && <Chip tone="info">Your unsaved changes from before are back</Chip>}
            </div>
            <div class="device-grid">
                <div class="card drawing-card">
                    <div class="card-head">
                        <h2>On the wall</h2>
                        {d.profile.leds && (
                            <Seg
                                label="Time of day"
                                value={night ? "night" : "day"}
                                onChange={(v) => setNight(v === "night")}
                                options={[
                                    {v: "day", label: "Day"},
                                    {v: "night", label: "Night"},
                                ]}
                            />
                        )}
                    </div>
                    <Drawing model={d.model} buttons={drawn} selected={selected} onSelect={setSelected} night={night} backlight={backlight} />
                    <p class="small muted">
                        Click a button to set it up.{" "}
                        {d.profile.leds
                            ? nightOff
                                ? "Night is off in this automation, so the LEDs keep their day colours."
                                : "LEDs as the current states would light them, with your changes. A preview: LED follow and Night Dim are not shown."
                            : "c4_device drives no LEDs on this model."}
                        {d.model === "C4-KC120277" && " Keycaps: the buttons this automation uses; the real layout comes from Zigbee2MQTT in a later version."}
                    </p>
                </div>
                <ButtonEditor key={selected} d={d} draft={draft} n={selected} cat={cat} edit={edit} />
            </div>
            <h2 class="section-title">Device settings</h2>
            <Settings draft={draft} cat={cat} edit={edit} />
            {d.automation && <Backups key={loaded.baseHash} id={id} cat={cat} onLoad={(c) => setDraft({...c, device: d.id})} />}
            {(dirty || saveError) && (
                <section class={`save-bar${saveError ? " failed" : ""}`} aria-label="Unsaved changes">
                    <span class="save-text">
                        {saveError ? (
                            <>
                                <Icon name="alert" size={16} /> {saveError}
                            </>
                        ) : d.automation ? (
                            "Unsaved changes"
                        ) : (
                            "Save to make this device's automation"
                        )}
                    </span>
                    {saveError?.includes("Reload") && (
                        <button type="button" class="btn" onClick={load}>
                            Reload
                        </button>
                    )}
                    {dirty && (
                        <button type="button" class="btn" onClick={discard} disabled={saving}>
                            Discard
                        </button>
                    )}
                    {dirty && (
                        <button type="button" class="btn primary" onClick={save} disabled={saving}>
                            {saving ? "Saving…" : "Save"}
                        </button>
                    )}
                </section>
            )}
        </div>
    );
}
