// One device, to edit: its drawing (Day / Night) showing the edits as they are made, the lights as they change and the
// LED alert it shows, the selected button's set-up, what its buttons last did (recent-runs.tsx), the device-wide
// settings, and Save, which writes its c4_device automation (a new one when it has none). A button's set-up, or the
// whole device's, can be copied to others (copy-set-up.tsx). A page opened before shows at once and refreshes behind;
// unsaved edits are kept in this browser until saved or discarded; earlier versions a save replaced can be loaded back.
// Below, its LED alerts (LedAlerts.tsx), each saved on its own, and the device's own settings, which are set on the
// device as they change (DeviceSettings.tsx), both apart from Save.
import {useEffect, useMemo, useRef, useState} from "preact/hooks";
import {shownAlert, shownWords} from "../../src/model/alert-preview";
import type {Catalogue} from "../../src/model/catalogue";
import {type ButtonConfig, type DeviceConfig, holdWorks, readConfig, type SceneLight, sceneProblems, setScene} from "../../src/model/device-config";
import {applyMove, type DeviceMove, stillMoving} from "../../src/model/device-move";
import {keepDraft, keptDraft, ticked} from "../../src/model/kept-draft";
import {type EntityState, nightFollows, nightLook} from "../../src/model/led-preview";
import {loadsOf} from "../../src/model/live-state";
import {type OtherUse, runsOn} from "../../src/model/other-automations";
import {backlightOf, captionOf, type DrawnButton, drawnButtons, engravable} from "../../src/model/preview";
import {HAS_KEYCAPS, KEEPS_OWN_LOAD, POSITIONS_HAVE_BEHAVIOUR, SETS_OWN_ON_LEVEL} from "../../src/model/profiles";
import {
    type CatalogueJson,
    catalogue,
    type DeviceDetail,
    details,
    entities,
    inventoryVersion,
    type Loaded,
    lastPress,
    loadAll,
    loadBackups,
    loadDevice,
    loadEntities,
    meta,
    saveAppearance,
    saveDevice,
} from "./api";
import {ActionEditor, ColourPicker, EntityPicker, nameOf as entityName, SceneEditor, SettingControl} from "./controls";
import {CopyButton, CopyDevice} from "./copy-set-up";
import {DeviceSettings} from "./DeviceSettings";
import {Drawing} from "./Drawing";
import {AutomationNames, ButtonList, EngravingField, FinishPicker, LeftList, LoadPill, OtherAutomations, PaddleMode, TapModes} from "./device-parts";
import {EveryDevice} from "./every-device";
import {HealthChips} from "./HealthChips";
import {KeycapsPanel} from "./KeycapsPanel";
import {confirmIt} from "./kit/dialog";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {Chip, Empty, Seg, Toggle} from "./kit/ui";
import {LedAlerts} from "./LedAlerts";
import {LastPress, type Recent, RecentList, useRecent} from "./recent-runs";
import {openReport} from "./report-problem";

/** What a button's Targets may be: the domains c4_device's Targets selector takes. */
const TARGET_DOMAINS = ["light", "switch", "fan", "input_boolean", "media_player", "humidifier", "siren", "remote"];

/** Where the browser keeps a device's unsaved changes (App.tsx removes them when a page that failed is reloaded without them). */
export const draftKey = (id: string) => `c4s.draft.${id}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The catalogue as the model takes it. */
const asCatalogue = (cat: CatalogueJson): Catalogue => ({inputs: new Map(Object.entries(cat.inputs)), sections: cat.sections});

/** How many inputs the draft changes from what Home Assistant has. */
function changeCount(draft: DeviceConfig, base: DeviceConfig): number {
    let n = same(draft.roomExtra, base.roomExtra) ? 0 : 1;
    draft.buttons.forEach((b, i) => {
        for (const k of Object.keys(b) as (keyof ButtonConfig)[]) if (!same(b[k], base.buttons[i][k])) n++;
    });
    for (const k of Object.keys(draft.settings)) if (!same(draft.settings[k], base.settings[k])) n++;
    return n;
}

/** A labelled row of the editor. */
function Row({label, help, children}: {label: string; help?: string; children: preact.ComponentChildren}) {
    return (
        <div class="edit-row">
            <div class="edit-label t-small" title={help}>
                {label}
            </div>
            <div class="edit-value">{children}</div>
        </div>
    );
}

/** A titled group of rows in the button editor. */
function Group({title, children}: {title: string; children: preact.ComponentChildren}) {
    return (
        <div class="edit-group">
            <h3 class="group-title t-overline">{title}</h3>
            {children}
        </div>
    );
}

/**
 * A note under a row that another automation handles too (a hold, a tap, the LEDs): it names them, and with `warn`
 * (this automation acts there as well) is a warning while any of them is on.
 */
function Elsewhere({uses, lead, tail = "", warn = false}: {uses: readonly OtherUse[]; lead: string; tail?: string; warn?: boolean}) {
    if (uses.length === 0) return null;
    const both = warn && uses.some((u) => u.enabled);
    return (
        <p class={`elsewhere t-small${both ? " warn" : ""}`}>
            <Icon name={both ? "alert" : "link"} size={14} class="inline-icon" />
            {lead} <AutomationNames uses={uses} live={meta.value?.mode === "live"} />
            {both ? tail : ""}.
        </p>
    );
}

function ButtonEditor({
    d,
    draft,
    n,
    count,
    cat,
    edit,
    go,
    drawn,
    recent,
    onEngrave,
}: {
    d: DeviceDetail;
    draft: DeviceConfig;
    n: number;
    count: number;
    cat: CatalogueJson;
    edit: (fn: (c: DeviceConfig) => DeviceConfig | undefined) => void;
    go: (n: number) => void;
    /** The button as drawn now: what it does and what that controls is doing. */
    drawn: DrawnButton | undefined;
    /** The device's recent runs: this button's last press shows under its name. */
    recent: Recent;
    /** Keeps the button's engraving (empty: back to Studio's own label). */
    onEngrave: (n: number, text: string) => void;
}) {
    const b = draft.buttons[n - 1];
    const label = d.buttons[n - 1]?.label ?? `Button ${n}`;
    const engraving = d.appearance?.engravings?.[String(n)] ?? "";
    const sameColours = draft.buttons.slice(0, count).every((x) => x.on === b.on && x.off === b.off && x.nightOn === b.nightOn && x.nightOff === b.nightOff);
    const coloursToAll = () =>
        edit((c) => {
            for (const x of c.buttons.slice(0, count)) Object.assign(x, {on: b.on, off: b.off, nightOn: b.nightOn, nightOff: b.nightOff});
            return undefined;
        });
    const modeInput = cat.inputs[`b${n}_mode`];
    const styleInput = cat.inputs[`b${n}_hold_style`];
    // a fan's speed steps; lights ramp, in a Hold style
    const works = holdWorks(draft, n);
    // the blueprint's option labels without their explanation ("Smooth - Zigbee2MQTT ramps …"), which the help gives
    const styles = ((styleInput?.selector.options ?? []) as {label: string; value: string}[]).map((o) => ({v: o.value, label: o.label.split(" - ")[0]}));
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
                const lights: SceneLight[] = cur.targets.map((t) => {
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
    const custom = b.mode !== "scene" && b.tap.kind !== "none";
    // what other automations do with this button and the device's LEDs
    const others = d.others ?? [];
    const runs = (g: "tap" | "hold" | "double" | "triple" | "quad") => runsOn(others, n, g);
    const ledSetters = others.filter((u) => u.leds === "sets");
    /** Room Night Mode on one tap count's row, while the blueprint has it: one tap count per button, so choosing it moves it there. */
    const roomNightOn = (g: "double" | "triple" | "quad") =>
        cat.inputs[`b${n}_room_night`]
            ? {
                  on: b.roomNight === g,
                  set: (on: boolean) =>
                      edit((c) => {
                          const x = c.buttons[n - 1];
                          if (on) x.roomNight = g;
                          else if (x.roomNight === g) x.roomNight = "none";
                          return undefined;
                      }),
              }
            : undefined;
    const moreTap = (g: "double" | "triple" | "quad", word: string) => {
        const here = b[g].kind !== "none" || b.roomNight === g;
        return <Elsewhere uses={runs(g)} lead={`A ${word} tap ${here ? "also runs" : "runs"}`} tail=", as well as the action here" warn={here} />;
    };
    return (
        <section class="card button-editor" aria-label={label}>
            <div class="card-head">
                <div class="button-title">
                    <h2>{label}</h2>
                    {drawn && (
                        <span class="button-now t-small">
                            <span class="muted">{drawn.does}</span>
                            <LoadPill load={drawn.load} />
                        </span>
                    )}
                </div>
                {count > 1 && (
                    <nav class="stepper" aria-label="Other buttons">
                        <button type="button" class="icon-btn" aria-label="Previous button" disabled={n <= 1} onClick={() => go(n - 1)}>
                            <Icon name="back" size={16} />
                        </button>
                        <span class="small muted">
                            {n} of {count}
                        </span>
                        <button type="button" class="icon-btn flip" aria-label="Next button" disabled={n >= count} onClick={() => go(n + 1)}>
                            <Icon name="back" size={16} />
                        </button>
                    </nav>
                )}
            </div>
            <LastPress recent={recent} button={n} />
            {problems.length > 0 && (
                <div class="chips problems">
                    {problems.map((p) => (
                        <Chip tone="bad" icon="alert">
                            {p}
                        </Chip>
                    ))}
                </div>
            )}
            <Group title="A tap">
                <Row label="Does" help={modeInput?.description}>
                    <TapModes value={b.mode} options={options} onChange={setMode} />
                    <Elsewhere
                        uses={runs("tap")}
                        lead="A tap also runs"
                        tail=", as well as what the tap does here"
                        warn={b.tap.kind !== "none" || loadsOf(b, draft).length > 0}
                    />
                </Row>
                {b.mode === "scene" ? (
                    <Row label="Scene" help="Each light's state and level. The Scene's lights are also its Targets, so the two always agree.">
                        <SceneEditor lights={b.tap.kind === "scene" ? b.tap.lights : []} onChange={(lights) => edit((c) => setScene(c, n, lights))} />
                    </Row>
                ) : (
                    <Row label="Targets" help={cat.inputs[`b${n}_targets`]?.description}>
                        <EntityPicker
                            value={b.targets}
                            domains={TARGET_DOMAINS}
                            onChange={(targets) => setButton({targets})}
                            placeholder="Pick the lights it controls…"
                        />
                    </Row>
                )}
                <Row label="Hold to dim" help={cat.inputs[`b${n}_hold`]?.description}>
                    <Toggle on={b.hold} onChange={(hold) => setButton({hold})} label="Hold to dim" />
                    {b.hold && works === "fan" && cat.inputs.fan_hold_tick && (
                        <span class="field-help">
                            A hold steps the fan's speed: {d.profile.kind === "paddle" ? "the top up, the bottom down" : "up from off or low, down from high"},
                            one speed every {String(draft.settings.fan_hold_tick ?? cat.inputs.fan_hold_tick.default)} s. Up from off starts at its lowest
                            speed, and down stops there, never off.
                        </span>
                    )}
                    <Elsewhere uses={runs("hold")} lead="Holding it runs" tail=", as well as this hold to dim" warn={b.hold} />
                </Row>
                {b.hold && styles.length > 0 && works !== "fan" && (
                    <Row label="Hold style" help={styleInput?.description}>
                        <Seg value={b.holdStyle} options={styles} onChange={(holdStyle) => setButton({holdStyle})} label="Hold style" />
                    </Row>
                )}
                {engravable(d.profile) && (
                    <Row
                        label="Engraving"
                        help="The text printed on this key, so the drawing looks like the wall. Studio keeps it; Home Assistant never sees it."
                    >
                        <EngravingField value={engraving} placeholder={captionOf(d.profile, b, label, entityName)} onSave={(text) => onEngrave(n, text)} />
                    </Row>
                )}
            </Group>
            <Group title="More taps">
                <Row label="Double">
                    <ActionEditor action={b.double} onChange={(double) => setButton({double})} roomNight={roomNightOn("double")} />
                    {moreTap("double", "double")}
                </Row>
                <Row label="Triple">
                    <ActionEditor action={b.triple} onChange={(triple) => setButton({triple})} roomNight={roomNightOn("triple")} />
                    {moreTap("triple", "triple")}
                </Row>
                <Row label="Quadruple">
                    <ActionEditor action={b.quad} onChange={(quad) => setButton({quad})} roomNight={roomNightOn("quad")} />
                    {moreTap("quad", "quadruple")}
                </Row>
            </Group>
            {d.profile.leds && (
                <Group title="Its LED">
                    {ledSetters.length > 0 && (
                        <Elsewhere uses={ledSetters} lead="This device's LEDs are also set by" tail=", so they may not show these colours" warn />
                    )}
                    <Row label="Lights for" help={cat.inputs[`b${n}_watch`]?.description}>
                        {b.mode === "room_off" || b.mode === "room_master" ? (
                            <span class="muted">Every button's targets and the Room extras</span>
                        ) : b.mode === "scene" ? (
                            <span class="muted">Whether the Scene is Active</span>
                        ) : null}
                        <EntityPicker value={b.watch} onChange={(watch) => setButton({watch})} placeholder="Its Targets (or pick entities to watch instead)" />
                    </Row>
                    <Row label="By day">
                        <span class="colours t-small">
                            On <ColourPicker label="Day colour when on" value={b.on} onChange={(on) => setButton({on})} />
                            Off <ColourPicker label="Day colour when off" value={b.off} onChange={(off) => setButton({off})} />
                        </span>
                    </Row>
                    <Row label="At night">
                        <span class="colours t-small">
                            On <ColourPicker label="Night colour when on" value={b.nightOn} day={b.on} onChange={(nightOn) => setButton({nightOn})} />
                            Off <ColourPicker label="Night colour when off" value={b.nightOff} day={b.off} onChange={(nightOff) => setButton({nightOff})} />
                        </span>
                    </Row>
                    {count > 1 && (
                        <div class="row-action">
                            <button
                                type="button"
                                class="btn small"
                                disabled={sameColours}
                                title={sameColours ? "Every button already has these colours" : undefined}
                                onClick={coloursToAll}
                            >
                                <Icon name="copy" size={14} /> {sameColours ? "Every button has these colours" : "Use these colours on every button"}
                            </button>
                        </div>
                    )}
                </Group>
            )}
            <details class="more" open={custom || b.led.length > 0}>
                <summary class="t-small">More options</summary>
                {b.mode !== "scene" && (
                    <Row label="Tap action" help="Optional: runs on a tap instead of what the tap does above.">
                        <ActionEditor action={b.tap} allowScene={false} onChange={(tap) => setButton({tap})} />
                    </Row>
                )}
                {d.profile.leds && (
                    <Row label="Other LEDs" help={cat.inputs[`b${n}_led`]?.description}>
                        <EntityPicker
                            value={b.led}
                            domains={["select"]}
                            onChange={(led) => setButton({led})}
                            placeholder="Its own LED (or pick colour selects)"
                        />
                    </Row>
                )}
            </details>
            <CopyButton d={d} draft={draft} n={n} edit={edit} />
        </section>
    );
}

function Settings({
    draft,
    base,
    cat,
    edit,
    below = {},
    children,
}: {
    draft: DeviceConfig;
    base: DeviceConfig;
    cat: CatalogueJson;
    edit: (fn: (c: DeviceConfig) => DeviceConfig | undefined) => void;
    /** What goes under a setting's row, by its key (Use on every device). */
    below?: Record<string, preact.ComponentChildren>;
    /** More cards for the same grid (Earlier versions). */
    children?: preact.ComponentChildren;
}) {
    const sections = cat.sections.filter((s) => s.key && s.key !== "device_section" && !/^b\d_section$/.test(s.key));
    const room = cat.inputs.room_extra;
    const fromDefault = (k: string) => !same(draft.settings[k], cat.inputs[k].default);
    return (
        <div class="settings">
            {room && (
                <details class="card setting-group">
                    <summary class="t-subhead">
                        <span>Room</span>
                        {draft.roomExtra.length > 0 && <Chip tone="info">{draft.roomExtra.length} extra</Chip>}
                        {!same(draft.roomExtra, base.roomExtra) && <Chip tone="warn">edited</Chip>}
                    </summary>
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
                </details>
            )}
            {sections.map((s) => {
                const custom = s.inputs.filter(fromDefault).length;
                const edited = s.inputs.filter((k) => !same(draft.settings[k], base.settings[k])).length;
                return (
                    <details class="card setting-group" key={s.key}>
                        <summary class="t-subhead">
                            <span>{s.name}</span>
                            {custom > 0 && <Chip tone="info">{custom} set</Chip>}
                            {edited > 0 && <Chip tone="warn">{edited} edited</Chip>}
                        </summary>
                        {s.inputs.map((k) => {
                            const input = cat.inputs[k];
                            return (
                                <div class={`edit-row setting${fromDefault(k) ? " changed" : ""}`}>
                                    <div class="edit-label t-small" title={input.description}>
                                        {input.name}
                                    </div>
                                    <div class="edit-value">
                                        <SettingControl
                                            input={input}
                                            value={draft.settings[k]}
                                            onChange={(nv) =>
                                                edit((c) => {
                                                    c.settings[k] = nv;
                                                    return undefined;
                                                })
                                            }
                                        />
                                    </div>
                                    {below[k] && <div class="edit-below">{below[k]}</div>}
                                </div>
                            );
                        })}
                    </details>
                );
            })}
            {children}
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
        <details class="card setting-group">
            <summary class="t-subhead">
                <span>Earlier versions</span>
                <Chip tone="muted">{list.length}</Chip>
            </summary>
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
        </details>
    );
}

/** The page's shape while it is first read: no jump when it arrives. */
function Skeleton() {
    return (
        <div class="page editing" aria-busy="true">
            <div class="page-head">
                <div>
                    <span class="skel skel-line skel-back" />
                    <span class="skel skel-title" />
                    <span class="skel skel-line skel-lede" />
                </div>
            </div>
            <div class="device-grid">
                <div class="card drawing-card">
                    <span class="skel skel-drawing" />
                </div>
                <div class="card">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <span class="skel skel-row" key={i} />
                    ))}
                </div>
            </div>
        </div>
    );
}

/** For a device set up in part by other automations: moving what c4_device can take over into this automation. */
function MoveBanner({move, onMove}: {move: DeviceMove; onMove: () => void}) {
    const count = new Set([...move.moved.map((m) => m.automation)]).size;
    return (
        <div class="banner info blueprint-banner">
            <span>
                {count === 1 ? "Another automation sets up" : `${count} other automations set up`} part of this device. Move it into this automation: it comes
                over as unsaved changes, for you to check here, and you pick which of the old ones saving turns off.
            </span>
            <button type="button" class="btn small primary" onClick={onMove}>
                Move into Studio
            </button>
        </div>
    );
}

/** For a device other automations set up in part, where nothing can move yet: what to do about each of them. */
function MoveAdvice({move}: {move: DeviceMove}) {
    const count = new Set(move.left.map((l) => l.automation)).size;
    return (
        <div class="banner info blueprint-banner move-advice">
            <span>
                {count === 1 ? "Another automation sets up" : `${count} other automations set up`} part of this device in a way Studio can't take over by
                itself:
                <LeftList left={move.left} />
            </span>
        </div>
    );
}

/**
 * A move under way: what comes over, the automations saving can turn off (those ticked; none is to start with), and what
 * doesn't move (with what to do instead).
 */
function MovePanel({
    move,
    live,
    off,
    onOff,
    onCancel,
}: {
    move: DeviceMove;
    live: boolean;
    off: readonly string[];
    onOff: (entityIds: string[]) => void;
    onCancel: () => void;
}) {
    return (
        <section class="card move-card" aria-label="Moving into Studio">
            <div class="card-head">
                <h2>Moving into Studio</h2>
                <button type="button" class="btn small" onClick={onCancel}>
                    Cancel the move
                </button>
            </div>
            <p class="small muted">
                The editor below shows it as this automation does it: a hold works the button's own Targets. Check it, change what you like, then save.
            </p>
            <h3>Comes over</h3>
            <ul class="move-list">
                {move.moved.map((m) => (
                    <li key={m.automation + m.what}>
                        <strong>{m.automation}:</strong> {m.what}
                    </li>
                ))}
            </ul>
            {move.replaces.length > 0 && (
                <>
                    <h3>Turn off when you save</h3>
                    <p class="small muted">
                        Tick one once you have looked at it and this is all it does: what else it did stops. Left on, it runs beside this automation. None is
                        deleted.
                    </p>
                    <ul class="move-list ticks">
                        {move.replaces.map((a) => (
                            <li key={a.entityId}>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={off.includes(a.entityId)}
                                        onChange={(e) =>
                                            onOff((e.target as HTMLInputElement).checked ? [...off, a.entityId] : off.filter((x) => x !== a.entityId))
                                        }
                                    />
                                    {a.alias}
                                </label>
                                {live && a.id && (
                                    <a href={`/config/automation/edit/${encodeURIComponent(a.id)}`} target="_top">
                                        Look at it
                                    </a>
                                )}
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {move.left.length > 0 && (
                <>
                    <h3>Doesn't move</h3>
                    <LeftList left={move.left} />
                </>
            )}
        </section>
    );
}

export function DevicePage({id}: {id: string}) {
    const cached = details.value[id] as Loaded | undefined;
    const [loaded, setLoaded] = useState<Loaded | null>(cached ?? null);
    const [draft, setDraft] = useState<DeviceConfig | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [changedThere, setChangedThere] = useState(false);
    const [saving, setSaving] = useState(false);
    const [restored, setRestored] = useState(false);
    /** A move into Studio, applied to the draft and not saved yet. */
    const [moving, setMoving] = useState<DeviceMove | null>(null);
    /** Which of the automations it replaces are ticked to turn off when saved: none until they are ticked. */
    const [turnOff, setTurnOff] = useState<string[]>([]);
    const off = ticked(moving, turnOff);
    const [selected, setSelected] = useState(1);
    /** Day or Night as picked on the drawing; until then, Night while the entity Night follows names is on. */
    const [nightChoice, setNight] = useState<boolean | null>(null);
    const [finding, setFinding] = useState(false);
    /** A button pointed at in the button list: its key is marked on the drawing. */
    const [pointed, setPointed] = useState<number | null>(null);
    const [lookBusy, setLookBusy] = useState(false);
    // a press on this device: with "Find a button" on, its button is selected
    const press = lastPress.value;
    useEffect(() => {
        if (!finding || !press || press.device !== id || !loaded) return;
        if (press.button >= 1 && press.button <= loaded.device.buttons.length) setSelected(press.button);
    }, [press?.at]);
    // what its buttons last did: read again after a press, and when its automation is saved
    const recent = useRecent(id, loaded?.baseHash ?? "");
    const draftRef = useRef<{draft: DeviceConfig | null; loaded: Loaded | null}>({draft: null, loaded: null});
    draftRef.current = {draft, loaded};
    /** Whether a save is under way, and whether the page was read again meanwhile. */
    const savingRef = useRef(false);
    const missed = useRef(false);

    /** Shows `r`; keeps the draft if it has edits, else starts from `r` (or the edits kept in this browser for it). */
    const adopt = (r: Loaded) => {
        // a save's own change comes back before its answer does: the page is read again once it is answered
        if (savingRef.current) {
            missed.current = true;
            return;
        }
        const cur = draftRef.current;
        const editing = !!cur.draft && !!cur.loaded && !same(cur.draft, cur.loaded.device.config);
        if (editing && cur.loaded && cur.loaded.baseHash !== r.baseHash) {
            setChangedThere(true);
            return;
        }
        setLoaded(r);
        if (editing) {
            // what it replaces may have been turned off or changed meanwhile
            setMoving((m) => m && stillMoving(m, r.device.move ?? null));
            return;
        }
        let text: string | null = null;
        try {
            text = localStorage.getItem(draftKey(id));
        } catch {
            /* no storage: no draft */
        }
        const kept = keptDraft(text, {baseHash: r.baseHash, config: r.device.config, move: r.device.move ?? null});
        // a move that changes nothing here (it only turns the old automation off) has no draft to come back with
        setMoving((m) => (kept ? kept.moving : m && stillMoving(m, r.device.move ?? null)));
        if (kept) setTurnOff(kept.turnOff);
        setRestored(!!kept);
        setDraft(structuredClone(kept?.config ?? r.device.config));
    };
    /** Reads the page again. `fresh`: what is edited gives way to it, but for what was edited after `sent` was saved. */
    const load = (fresh = false, sent?: DeviceConfig) =>
        loadDevice(id).then(
            (r) => {
                if (fresh) {
                    setChangedThere(false);
                    setMoving(null);
                    setLoaded(r);
                    const now = draftRef.current.draft;
                    if (!sent || !now || same(now, sent)) setDraft(structuredClone(r.device.config));
                    setRestored(false);
                } else adopt(r);
                setSaveError(null);
            },
            (e: Error) => setError(e.message),
        );

    useEffect(() => {
        setError(null);
        setSelected(1);
        setChangedThere(false);
        setMoving(null);
        draftRef.current = {draft: null, loaded: null};
        const hit = details.value[id];
        if (hit) adopt(hit);
        else {
            setLoaded(null);
            setDraft(null);
        }
        load();
        loadEntities();
    }, [id]);
    // the automation or device changed in Home Assistant: read the page again (the draft stays if it has edits)
    useEffect(() => {
        if (inventoryVersion.value > 0) load();
    }, [inventoryVersion.value]);

    const dirty = useMemo(() => !!loaded && !!draft && !same(draft, loaded.device.config), [loaded, draft]);
    // a move may have nothing to change here and still turn the old automation off
    const unsaved = dirty || off.length > 0;
    useEffect(() => {
        if (!loaded || !draft) return;
        try {
            if (dirty) localStorage.setItem(draftKey(id), keepDraft(loaded.baseHash, draft, moving, turnOff));
            else localStorage.removeItem(draftKey(id));
        } catch {
            /* no storage */
        }
    }, [dirty, draft, moving, turnOff, loaded?.baseHash]);
    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (dirty) e.preventDefault();
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    const cat = catalogue.value;
    const save = async () => {
        if (!loaded || !draft || saving) return;
        setSaving(true);
        savingRef.current = true;
        missed.current = false;
        setSaveError(null);
        const sent = draft;
        const r = await saveDevice(id, draft, loaded.baseHash, off);
        savingRef.current = false;
        setSaving(false);
        if (!r.ok) {
            setSaveError(r.error);
            if (missed.current) loadDevice(id).then(adopt, () => {});
            return;
        }
        if (moving) {
            const done = r.turnedOff?.length ?? 0;
            const failed = r.stillOn?.length ?? 0;
            if (done) toast(`Moved in: ${done} automation${done === 1 ? "" : "s"} turned off`, "ok");
            if (failed)
                toast(
                    `${failed} automation${failed === 1 ? "" : "s"} couldn't be turned off: turn ${failed === 1 ? "it" : "them"} off in Home Assistant`,
                    "warn",
                );
            setMoving(null);
        }
        try {
            localStorage.removeItem(draftKey(id));
        } catch {
            /* fine */
        }
        toast(r.created ? "Saved: the automation is made and running" : "Saved", "ok");
        await load(true, sent);
        loadAll();
    };
    // Ctrl / Cmd + S saves
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && unsaved) {
                e.preventDefault();
                save();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    if (error && !loaded) return <Empty>{error}</Empty>;
    if (!loaded || !draft || !cat) return <Skeleton />;
    const d = loaded.device;

    const edit = (fn: (c: DeviceConfig) => DeviceConfig | undefined) =>
        setDraft((cur) => {
            if (!cur) return cur;
            const next = structuredClone(cur);
            return fn(next) ?? next;
        });
    const discard = async () => {
        if (await confirmIt({title: "Discard your changes?", body: "The device goes back to what Home Assistant has.", confirm: "Discard", danger: true})) {
            setDraft(structuredClone(d.config));
            setMoving(null);
            setSaveError(null);
        }
    };
    const startMove = () => {
        if (!d.move) return;
        setDraft(applyMove(draft, d.move));
        setMoving(d.move);
        setTurnOff([]);
    };
    /** An earlier version, in place of what is here: a move under way isn't part of it. */
    const loadEarlier = (c: DeviceConfig) => {
        setDraft({...c, device: d.id});
        setMoving(null);
    };
    const cancelMove = () => {
        setDraft(structuredClone(d.config));
        setMoving(null);
    };
    const movable = !!d.move && (d.move.buttons.length > 0 || Object.keys(d.move.settings).length > 0 || d.move.replaces.length > 0);
    // during a move, the automations ticked to turn off are as good as off: no note or list names them
    const replacing = new Set(off);
    const shown = replacing.size ? {...d, others: (d.others ?? []).filter((u) => !replacing.has(u.entityId))} : d;

    // the drawing follows the edits, and the lights as Home Assistant reports them (live)
    const states: Record<string, EntityState> = Object.fromEntries(Object.entries(d.entities).map(([e, s]) => [e, {state: s.state, attributes: s.attributes}]));
    for (const e of entities.value ?? []) states[e.entity_id] = {state: e.state, attributes: {...states[e.entity_id]?.attributes, brightness: e.brightness}};
    // what the LED alerts read, as the page was read with it; the live states above are newer
    for (const a of loaded.alerts ?? []) for (const [e, state] of Object.entries(a.states ?? {})) states[e] ??= {state};
    const night = (nightChoice ?? nightFollows(draft, states) ?? false) && d.profile.leds;
    const labels = d.buttons.map((b) => b.label);
    const alert = d.profile.leds ? shownAlert(loaded.alerts ?? [], states, d.model) : null;
    const drawn = drawnButtons({
        profile: d.profile,
        labels: d.buttons.map((b) => b.label),
        config: draft,
        states,
        night,
        nameOf: entityName,
        engravings: d.appearance?.engravings,
        own: d.ownLoads,
        paddle: d.paddle,
        alert,
    });
    const nightOff = night && draft.settings.night_enabled !== true;
    // night, but a room light is on and the night look waits for the dark (Only once the room lights are off)
    const roomLit = night && !nightOff && !nightLook(draft, states, true);
    const follows = typeof draft.settings.night_entity === "string" && draft.settings.night_entity ? draft.settings.night_entity : null;
    const changes = dirty ? changeCount(draft, d.config) : 0;

    /** Keeps a change to the device's look (finish, engravings): Studio's own, saved at once, apart from the automation. */
    const setLook = async (patch: {finish?: string; engraving?: [number, string]}, done: string) => {
        const cur = d.appearance ?? {};
        const engravings = {...cur.engravings};
        if (patch.engraving) engravings[String(patch.engraving[0])] = patch.engraving[1];
        setLookBusy(true);
        const r = await saveAppearance(id, {finish: patch.finish ?? cur.finish, engravings});
        setLookBusy(false);
        if (!r.ok) toast(r.error, "error");
        else {
            setLoaded((l) => (l ? {...l, device: {...l.device, appearance: r.appearance}} : l));
            toast(done, "ok");
        }
    };

    return (
        <div class="page editing">
            <div class="page-head">
                <div>
                    <a class="back t-small" href="#/devices">
                        <Icon name="back" size={16} /> Devices
                    </a>
                    <h1>{d.name}</h1>
                    <p class="lede">
                        {d.modelName} · {d.model}
                        {d.area ? ` · ${d.area}` : ""}
                    </p>
                </div>
                <div class="toolbar">
                    <CopyDevice d={d} unsaved={unsaved} />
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
                <HealthChips health={d.health} />
                {restored && dirty && <Chip tone="info">Your unsaved changes from before are back</Chip>}
                {changedThere && (
                    <Chip tone="warn" icon="alert">
                        Changed in Home Assistant while you were editing
                    </Chip>
                )}
            </div>
            {movable && !moving && d.move && <MoveBanner move={d.move} onMove={startMove} />}
            {!movable && !moving && d.move && d.move.left.length > 0 && <MoveAdvice move={d.move} />}
            {moving && <MovePanel move={moving} live={meta.value?.mode === "live"} off={off} onOff={setTurnOff} onCancel={cancelMove} />}
            <div class="device-grid">
                <div class="card drawing-card">
                    <div class="card-head">
                        <h2>On the wall</h2>
                        <button
                            type="button"
                            class={`btn small${finding ? " primary" : ""}`}
                            aria-pressed={finding}
                            title="Press a button on the wall to pick it here"
                            onClick={() => setFinding(!finding)}
                        >
                            <Icon name="search" size={14} /> Find
                        </button>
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
                    <Drawing
                        model={d.model}
                        buttons={drawn}
                        selected={selected}
                        onSelect={setSelected}
                        night={night}
                        backlight={backlightOf(d.model, draft, states, night)}
                        caps={d.keycaps?.caps ?? null}
                        flash={press && press.device === id ? {button: press.button, at: press.at} : null}
                        finish={d.appearance?.finish}
                        highlight={pointed}
                    />
                    {alert && (
                        <p class="alert-now t-small" role="status">
                            <Icon name="alert" size={14} class="inline-icon alert-icon" />
                            LED alert: {shownWords(alert, labels)}
                        </p>
                    )}
                    {finding && <p class="note find-hint t-small">Press a button on the wall: it is picked here.</p>}
                    <PaddleMode
                        paddle={d.paddle ?? []}
                        keypad={POSITIONS_HAVE_BEHAVIOUR.has(d.model)}
                        labels={d.buttons.map((b) => b.label)}
                        sharedWith={d.sharedWith ?? []}
                        keepLoad={
                            KEEPS_OWN_LOAD.has(d.model) && cat.inputs.keep_load_on
                                ? {
                                      input: cat.inputs.keep_load_on,
                                      value: draft.settings.keep_load_on,
                                      onChange: (v) =>
                                          edit((c) => {
                                              c.settings.keep_load_on = v;
                                              return undefined;
                                          }),
                                  }
                                : undefined
                        }
                    />
                    <OtherAutomations uses={shown.others ?? []} labels={d.buttons.map((b) => b.label)} live={meta.value?.mode === "live"} />
                    <FinishPicker value={d.appearance?.finish} busy={lookBusy} onChange={(finish) => setLook({finish}, `Drawn in ${finish}`)} />
                    <ButtonList buttons={drawn} selected={selected} onSelect={setSelected} onPoint={setPointed} />
                    <RecentList recent={recent} labels={drawn.map((b) => (b.engraved && b.caption ? b.caption : b.label))} onPick={setSelected} />
                    {d.keycaps && <KeycapsPanel id={id} keycaps={d.keycaps} configured={!!d.automation} />}
                    <p class="small muted">
                        {d.profile.leds
                            ? nightOff
                                ? "Night is off in this automation, so the LEDs keep their day colours."
                                : roomLit
                                  ? "A room light is on, so the LEDs keep their day look: the night look waits until the room lights are off."
                                  : "The LEDs follow the lights as they change, with your edits."
                            : "c4_device drives no LEDs on this model."}
                        {d.profile.leds &&
                            !nightOff &&
                            follows &&
                            ` Night follows ${entityName(follows)}, which is ${states[follows]?.state === "on" ? "on" : "off"} now.`}
                        {HAS_KEYCAPS.has(d.model) && !d.keycaps?.caps && " Until its keycaps are set, it shows the buttons this automation uses."}
                    </p>
                </div>
                <ButtonEditor
                    key={selected}
                    d={shown}
                    draft={draft}
                    n={selected}
                    count={d.buttons.length}
                    cat={cat}
                    edit={edit}
                    go={setSelected}
                    drawn={drawn[selected - 1]}
                    recent={recent}
                    onEngrave={(n, text) =>
                        setLook({engraving: [n, text]}, text ? `Engraving kept: “${text}”` : "Engraving cleared: Studio's own label is back")
                    }
                />
            </div>
            {d.profile.leds && <LedAlerts d={d} alerts={loaded.alerts ?? []} onChanged={() => load()} />}
            <h2 class="section-title">Automation settings</h2>
            <Settings
                draft={draft}
                base={d.config}
                cat={cat}
                edit={edit}
                below={{
                    ...(cat.inputs.night_entity && d.automation
                        ? {
                              night_entity: (
                                  <EveryDevice
                                      id={id}
                                      input={cat.inputs.night_entity}
                                      value={draft.settings.night_entity}
                                      saved={d.config.settings.night_entity}
                                      shown={d.config.settings.night_entity ? entityName(String(d.config.settings.night_entity)) : "the clock"}
                                  />
                              ),
                          }
                        : {}),
                    ...(SETS_OWN_ON_LEVEL.has(d.model)
                        ? {
                              night_dim_when: (
                                  <p class="setting-note small muted">
                                      On this dimmer it covers its own load too, while {POSITIONS_HAVE_BEHAVIOUR.has(d.model) ? "a button" : "the paddle"}{" "}
                                      switches it: its Default On Brightness goes to the night level, never below its Min brightness, and to the Day level (or
                                      100 %) by day.
                                  </p>
                              ),
                          }
                        : {}),
                }}
            >
                {d.automation && <Backups key={loaded.baseHash} id={id} cat={cat} onLoad={loadEarlier} />}
            </Settings>
            <DeviceSettings id={id} settings={d.settings ?? []} onSet={() => load()} />
            {(unsaved || saveError || changedThere) && (
                <section class={`save-bar${saveError ? " failed" : ""}`} aria-label="Unsaved changes">
                    <span class="save-text t-label">
                        {saveError ? (
                            <>
                                <Icon name="alert" size={16} /> {saveError}
                            </>
                        ) : changedThere ? (
                            "Changed in Home Assistant while you were editing: reload to see it (your edits are dropped)"
                        ) : moving ? (
                            off.length ? (
                                `Save to move it in: ${off.length} automation${off.length === 1 ? " is" : "s are"} turned off`
                            ) : (
                                "Save to move it in"
                            )
                        ) : d.automation ? (
                            `${changes} unsaved change${changes === 1 ? "" : "s"}`
                        ) : (
                            "Save to make this device's automation"
                        )}
                    </span>
                    {(changedThere || saveError?.includes("Reload")) && (
                        <button type="button" class="btn" onClick={() => load(true)}>
                            Reload
                        </button>
                    )}
                    {saveError && !saveError.includes("Reload") && (
                        <button type="button" class="btn" onClick={() => openReport(`Saving failed: ${saveError}`)}>
                            Report a problem
                        </button>
                    )}
                    {unsaved && (
                        <button type="button" class="btn" onClick={discard} disabled={saving}>
                            Discard
                        </button>
                    )}
                    {unsaved && (
                        <button type="button" class="btn primary" onClick={save} disabled={saving} title="Ctrl+S">
                            {saving ? "Saving…" : "Save"}
                        </button>
                    )}
                </section>
            )}
        </div>
    );
}
