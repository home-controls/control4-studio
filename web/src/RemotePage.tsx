// One remote, to edit: its drawing (Day / Night on an SR260) with its screen as c4_remote will show it and the keys as
// they are set up, the selected key's set-up (send to the player, run an action, or nothing) or the screen's, its
// menus, the player settings, and Save, which writes its c4_remote automation (a new one when it has none). A remote
// still on the older remote blueprints can be moved: their set-up comes in as unsaved edits, with what doesn't move,
// and Save then turns the older automations off. Like the
// device page (DevicePage.tsx): a page opened before shows at once and refreshes behind; unsaved edits are kept in this
// browser until saved or discarded; earlier versions a save replaced can be loaded back.
import {useEffect, useMemo, useRef, useState} from "preact/hooks";
import type {Action} from "../../src/model/device-config";
import type {EntityState} from "../../src/model/led-preview";
import type {RemoteKey, RemoteProfile} from "../../src/model/profiles";
import {
    type KeyAction,
    type KeyEffect,
    keyBehaviour,
    type MenuConfig,
    menuHasContent,
    type RemoteConfig,
    type RemoteRules,
    readRemoteConfig,
    VOLUME_KEYS,
} from "../../src/model/remote-config";
import {OLDER_ONLY, stillMovingRemote} from "../../src/model/remote-migration";
import {type ScreenLook, screenLook} from "../../src/model/screen-preview";
import {
    entities,
    installRemoteBlueprint,
    inventoryVersion,
    type LoadedRemote,
    lastKey,
    loadAll,
    loadEntities,
    loadMovePlan,
    loadRemote,
    loadRemoteBackups,
    type MovePlan,
    meta,
    type RemoteCatalogueJson,
    type RemoteDetail,
    remoteBlueprint,
    remoteCatalogue,
    remoteDetails,
    saveRemote,
} from "./api";
import {useEarlierCopies} from "./blueprint-copies";
import {ActionEditor, EntityPicker, nameOf, SettingControl} from "./controls";
import {LeftList} from "./device-parts";
import {HealthChips} from "./HealthChips";
import {confirmIt} from "./kit/dialog";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {Chip, Empty, Seg, Toggle} from "./kit/ui";
import {RemoteDrawing} from "./RemoteDrawing";
import {openReport} from "./report-problem";

/** Where the browser keeps a remote's unsaved changes (App.tsx removes them when a page that failed is reloaded without them). */
export const draftKey = (id: string) => `c4s.remote-draft.${id}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** c4_remote's rules as the model takes them. */
const asRules = (cat: RemoteCatalogueJson): RemoteRules => ({
    catalogue: {inputs: new Map(Object.entries(cat.inputs)), sections: cat.sections},
    presets: cat.presets,
    repeatKeys: cat.repeatKeys,
    transportKeys: cat.transportKeys,
    renamed: cat.renamed,
});

/** How many inputs the draft changes from what Home Assistant has. */
function changeCount(draft: RemoteConfig, base: RemoteConfig): number {
    let n = 0;
    for (const [k, v] of Object.entries(draft.keys)) {
        if (v.command !== base.keys[k]?.command) n++;
        if (!same(v.action, base.keys[k]?.action)) n++;
    }
    for (const k of Object.keys(draft.settings)) if (!same(draft.settings[k], base.settings[k])) n++;
    draft.menus.forEach((m, i) => {
        const b = base.menus[i];
        for (const f of ["key", "title", "kind", "player", "exclude", "entities", "followRoom", "areas", "actionFirst"] as const) if (!same(m[f], b?.[f])) n++;
        m.items.forEach((it, j) => {
            if (it.label !== b?.items[j]?.label) n++;
            if (!same(it.action, b?.items[j]?.action)) n++;
        });
    });
    return n;
}

/** A menu's title as the remote shows it: its own, else the name of the key that shows it. */
function menuTitle(m: MenuConfig, keys: RemoteKey[]): string {
    return m.title.trim() || keys.find((k) => k.key === m.key)?.label || "Menu";
}

/** What a media_player action is called. */
const PLAYER_WORDS: Record<string, string> = {
    volume_up: "Volume up",
    volume_down: "Volume down",
    volume_mute: "Mute",
    media_play: "Play",
    media_pause: "Pause",
    media_stop: "Stop",
    media_next_track: "Next track",
    media_previous_track: "Previous track",
};

/** What a key's press does, in a few words. */
function effectText(e: KeyEffect, draft?: RemoteConfig, keys: RemoteKey[] = []): string {
    if (e.kind === "menu") {
        const m = draft?.menus[e.menu - 1];
        return `${e.action ? "Runs its action, then shows" : "Shows"} menu ${e.menu}${m ? `: ${menuTitle(m, keys)}` : ""}`;
    }
    if (e.kind === "action") return "Runs its action";
    if (e.kind === "command") return `Sends “${e.command}” to ${nameOf(e.entity)}${e.from === "preset" ? " (the preset's)" : ""}`;
    if (e.kind === "player") return `${PLAYER_WORDS[e.action] ?? e.action} on ${nameOf(e.entity)}`;
    return "Nothing";
}

/** A labelled row of the editor (as the device page's). */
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

type Mode = "player" | "action" | "nothing";
const MODES: {value: Mode; icon: string; title: string; hint: string}[] = [
    {value: "player", icon: "play", title: "Send to the player", hint: "Its command, or the preset's"},
    {value: "action", icon: "pencil", title: "Run an action", hint: "Anything, once per press"},
    {value: "nothing", icon: "x", title: "Nothing", hint: "The key does nothing"},
];
const modeOf = (k: {command: string; action: KeyAction}): Mode =>
    k.action.kind !== "none" ? "action" : k.command.trim().toLowerCase() === "none" ? "nothing" : "player";

/** The selected key: what a press does, its command or its action, and whether holding it repeats. */
function KeyEditor({
    k,
    keys,
    draft,
    rules,
    states,
    edit,
    go,
    onMenu,
}: {
    k: RemoteKey;
    keys: RemoteKey[];
    draft: RemoteConfig;
    rules: RemoteRules;
    states: Readonly<Record<string, EntityState>>;
    edit: (fn: (c: RemoteConfig) => void) => void;
    go: (key: string) => void;
    /** Opens menu `n` in the Menus section. */
    onMenu: (n: number) => void;
}) {
    const conf = draft.keys[k.key] ?? {command: "", action: {kind: "none"} as KeyAction};
    // "Run an action" picked before the action is: the editor shows until it is set or another mode is picked
    const [mode, setMode] = useState<Mode>(modeOf(conf));
    useEffect(() => {
        if (modeOf(conf) !== "player" || mode !== "action") setMode(modeOf(conf));
    }, [conf.command, JSON.stringify(conf.action)]);
    const {effect, repeats} = keyBehaviour(draft, rules, k.key, states);
    const preset = rules.presets[String(draft.settings.preset)]?.[k.key];
    const transport = draft.settings.transport === "media_player" && k.key in rules.transportKeys;
    const blank =
        k.key in VOLUME_KEYS
            ? `blank: ${PLAYER_WORDS[VOLUME_KEYS[k.key]]} on the volume player`
            : transport
              ? `blank: ${PLAYER_WORDS[rules.transportKeys[k.key]]} on the transport player`
              : preset
                ? `blank: the preset's “${preset}”`
                : "blank: nothing";
    const set = (patch: Partial<{command: string; action: KeyAction}>) =>
        edit((c) => {
            c.keys[k.key] = {...(c.keys[k.key] ?? conf), ...patch};
        });
    const pick = (m: Mode) => {
        setMode(m);
        if (m === "nothing") set({command: "none", action: {kind: "none"}});
        else if (m === "player") set({command: conf.command.trim().toLowerCase() === "none" ? "" : conf.command, action: {kind: "none"}});
    };
    const at = keys.findIndex((x) => x.key === k.key);
    const why =
        effect.kind === "nothing" && mode === "player"
            ? !draft.settings.remote_target || (Array.isArray(draft.settings.remote_target) && !draft.settings.remote_target.length)
                ? "Nothing yet: pick the player's remote entity under Player."
                : "Nothing: this key has no command. Type one, or pick a preset under Player."
            : null;
    return (
        <section class="card button-editor" aria-label={k.label}>
            <div class="card-head">
                <div class="button-title">
                    <h2>{k.label}</h2>
                    <span class="button-now t-small muted">
                        {effectText(effect, draft, keys)}
                        {repeats ? " · repeats while held" : ""}
                    </span>
                </div>
                <nav class="stepper" aria-label="Other keys">
                    <button type="button" class="icon-btn" aria-label="Previous key" disabled={at <= 0} onClick={() => go(keys[at - 1].key)}>
                        <Icon name="back" size={16} />
                    </button>
                    <span class="small muted">
                        {at + 1} of {keys.length}
                    </span>
                    <button type="button" class="icon-btn flip" aria-label="Next key" disabled={at >= keys.length - 1} onClick={() => go(keys[at + 1].key)}>
                        <Icon name="back" size={16} />
                    </button>
                </nav>
            </div>
            {effect.kind === "menu" && (
                <p class="note key-menu t-small">
                    <span>
                        {effect.action
                            ? `This key runs its action, below, then shows menu ${effect.menu}.`
                            : `This key shows menu ${effect.menu}. What's below runs only while that menu has nothing to list.`}
                    </span>
                    <button type="button" class="btn small" onClick={() => onMenu(effect.menu)}>
                        Edit menu {effect.menu}
                    </button>
                </p>
            )}
            <div class="tap-modes" role="radiogroup" aria-label="What a press does">
                {MODES.map((m) => (
                    // biome-ignore lint/a11y/useSemanticElements: a card that picks a mode; role and aria-checked say what it is
                    <button
                        type="button"
                        role="radio"
                        aria-checked={mode === m.value}
                        class={`tap-mode${mode === m.value ? " current" : ""}`}
                        aria-label={`${m.title}: ${m.hint}`}
                        onClick={() => mode !== m.value && pick(m.value)}
                    >
                        <Icon name={m.icon} size={18} />
                        <span class="tap-mode-text">
                            <b class="t-small">{m.title}</b>
                            <small class="t-small">{m.hint}</small>
                        </span>
                    </button>
                ))}
            </div>
            {mode === "player" && (
                <Row label="Command" help="Sent to the remote entity set under Player, in the spelling its integration uses.">
                    <input
                        class="command-input t-code"
                        type="text"
                        aria-label={`${k.label} command`}
                        placeholder={blank}
                        value={conf.command.trim().toLowerCase() === "none" ? "" : conf.command}
                        onInput={(e) => set({command: (e.target as HTMLInputElement).value})}
                    />
                    {why && <p class="field-help key-does">{why}</p>}
                </Row>
            )}
            {mode === "action" && (
                <Row label="Action" help="Runs instead of a command, once per press, also when the key is held.">
                    <ActionEditor
                        action={conf.action as Action}
                        allowScene={false}
                        onChange={(a) => set({action: a.kind === "none" ? {kind: "none"} : (a as KeyAction)})}
                    />
                </Row>
            )}
            <p class="small muted key-does">
                {repeats
                    ? "Holding this key does it again about ten times a second."
                    : rules.repeatKeys.includes(k.key)
                      ? "This key repeats while held, but an action runs once per press."
                      : "Holding this key does it once."}
            </p>
        </section>
    );
}

/** A section of settings drawn from c4_remote's catalogue (as the device page's). */
function SettingsSection({
    title,
    keys,
    cat,
    draft,
    base,
    edit,
    open,
}: {
    title: string;
    keys: string[];
    cat: RemoteCatalogueJson;
    draft: RemoteConfig;
    base: RemoteConfig;
    edit: (fn: (c: RemoteConfig) => void) => void;
    open?: boolean;
}) {
    const fromDefault = (k: string) => !same(draft.settings[k], cat.inputs[k]?.default);
    const custom = keys.filter(fromDefault).length;
    const edited = keys.filter((k) => !same(draft.settings[k], base.settings[k])).length;
    return (
        <details class="card setting-group" open={open}>
            <summary class="t-subhead">
                <span>{title}</span>
                {custom > 0 && <Chip tone="info">{custom} set</Chip>}
                {edited > 0 && <Chip tone="warn">{edited} edited</Chip>}
            </summary>
            {keys.map((k) => {
                const input = cat.inputs[k];
                if (!input) return null;
                return (
                    <div class={`edit-row setting${fromDefault(k) ? " changed" : ""}`} key={k}>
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
                                    })
                                }
                            />
                        </div>
                    </div>
                );
            })}
        </details>
    );
}

/** The screen's own editor, when the screen is selected: its lines, and an SR260's text colour. */
function ScreenEditor({
    look,
    profile,
    cat,
    draft,
    base,
    edit,
}: {
    look: ScreenLook;
    profile: RemoteProfile;
    cat: RemoteCatalogueJson;
    draft: RemoteConfig;
    base: RemoteConfig;
    edit: (fn: (c: RemoteConfig) => void) => void;
}) {
    const section = (key: string) => cat.sections.find((s) => s.key === key)?.inputs ?? [];
    return (
        <section class="card button-editor" aria-label="Screen">
            <div class="card-head">
                <div class="button-title">
                    <h2>Screen</h2>
                    <span class="button-now t-small muted">
                        {look.line1}
                        {look.line2 ? ` · ${look.line2}` : ""}
                    </span>
                </div>
            </div>
            <div class="settings stacked">
                <SettingsSection title="Lines" keys={section("screen_section")} cat={cat} draft={draft} base={base} edit={edit} open />
                {profile.textColour && (
                    <SettingsSection title="Text colour" keys={section("text_colour_section")} cat={cat} draft={draft} base={base} edit={edit} open />
                )}
            </div>
            {!profile.textColour && <p class="small muted key-does">An SR250's text colour can't be set.</p>}
        </section>
    );
}

/** A select's options, as a catalogue input's selector gives them. */
const optionsOf = (cat: RemoteCatalogueJson, key: string) => (cat.inputs[key]?.selector.options ?? []) as {label: string; value: string}[];

/** One menu: the key that shows it, its title, what's in it, and what fills it. */
function MenuCard({
    n,
    m,
    base,
    cat,
    areaNames,
    shadowedBy,
    open,
    onToggle,
    edit,
}: {
    n: number;
    m: MenuConfig;
    base: MenuConfig | undefined;
    cat: RemoteCatalogueJson;
    areaNames: Readonly<Record<string, string>>;
    /** An earlier menu on the same key that shows instead of this one; 0 for none. */
    shadowedBy: number;
    open: boolean;
    onToggle: (open: boolean) => void;
    edit: (fn: (c: RemoteConfig) => void) => void;
}) {
    const set = (patch: Partial<MenuConfig>) =>
        edit((c) => {
            Object.assign(c.menus[n - 1], patch);
        });
    const setItem = (j: number, patch: Partial<MenuConfig["items"][number]>) =>
        edit((c) => {
            Object.assign(c.menus[n - 1].items[j], patch);
        });
    const keyName = optionsOf(cat, `menu_${n}_key`).find((o) => o.value === m.key)?.label;
    const kinds = optionsOf(cat, `menu_${n}_kind`);
    const lastItem = m.items.reduce((last, it, j) => (it.label.trim() || it.action.kind !== "none" ? j : last), -1);
    const shownItems = Math.min(m.items.length, Math.max(1, lastItem + 2));
    const areas = Object.entries(areaNames).sort((a, b) => a[1].localeCompare(b[1]));
    const has = menuHasContent(m);
    return (
        <details class="card setting-group menu-card" id={`menu-${n}`} open={open} onToggle={(e) => onToggle((e.currentTarget as HTMLDetailsElement).open)}>
            <summary class="t-subhead">
                <span>Menu {n}</span>
                {m.key !== "none" ? <Chip tone={has ? "info" : "muted"}>{keyName ?? m.key}</Chip> : <Chip tone="muted">Not shown</Chip>}
                {m.key !== "none" && !has && <Chip tone="warn">Nothing to list</Chip>}
                {shadowedBy > 0 && <Chip tone="warn">Menu {shadowedBy} shows instead</Chip>}
                {!same(m, base) && <Chip tone="warn">edited</Chip>}
            </summary>
            <Row label="Shown by" help={cat.inputs[`menu_${n}_key`]?.description}>
                <select class="select" aria-label={`Menu ${n} shown by`} value={m.key} onChange={(e) => set({key: (e.target as HTMLSelectElement).value})}>
                    {optionsOf(cat, `menu_${n}_key`).map((o) => (
                        <option value={o.value}>{o.label}</option>
                    ))}
                </select>
            </Row>
            {m.key !== "none" && (
                <Row label="Also run the key's action" help={cat.inputs[`menu_${n}_action_first`]?.description}>
                    <Toggle on={m.actionFirst} onChange={(v: boolean) => set({actionFirst: v})} label={`Menu ${n}: also run the key's action`} />
                </Row>
            )}
            <Row label="Title" help={cat.inputs[`menu_${n}_title`]?.description}>
                <input
                    class="text-input"
                    type="text"
                    aria-label={`Menu ${n} title`}
                    placeholder={keyName && m.key !== "none" ? `blank: ${keyName.replace(/ \(SR260\)$/, "")}` : ""}
                    value={m.title}
                    onInput={(e) => set({title: (e.target as HTMLInputElement).value})}
                />
            </Row>
            <Row label="What's in it">
                <select
                    class="select"
                    aria-label={`Menu ${n}: what's in it`}
                    value={m.kind}
                    onChange={(e) => set({kind: (e.target as HTMLSelectElement).value})}
                >
                    {kinds.map((o) => (
                        <option value={o.value}>{o.label}</option>
                    ))}
                </select>
            </Row>
            {m.kind === "custom" &&
                m.items.slice(0, shownItems).map((it, j) => (
                    <Row label={`Item ${j + 1}`}>
                        <input
                            class="text-input"
                            type="text"
                            aria-label={`Menu ${n} item ${j + 1}`}
                            placeholder="Its label on the screen"
                            value={it.label}
                            onInput={(e) => setItem(j, {label: (e.target as HTMLInputElement).value})}
                        />
                        {(it.label.trim() || it.action.kind !== "none") && (
                            <ActionEditor
                                action={it.action as Action}
                                allowScene={false}
                                onChange={(a) => setItem(j, {action: a.kind === "none" ? {kind: "none"} : (a as KeyAction)})}
                            />
                        )}
                    </Row>
                ))}
            {m.kind === "sources" && (
                <>
                    <Row label="Sources of" help={cat.inputs[`menu_${n}_player`]?.description}>
                        <EntityPicker
                            value={typeof m.player === "string" && m.player ? [m.player] : []}
                            multiple={false}
                            domains={["media_player"]}
                            onChange={(v) => set({player: v[0] ?? []})}
                        />
                    </Row>
                    <Row label="Left out" help={cat.inputs[`menu_${n}_exclude`]?.description}>
                        <input
                            class="text-input"
                            type="text"
                            aria-label={`Menu ${n} sources left out`}
                            placeholder="HDMI 1|HDMI 2"
                            value={m.exclude}
                            onInput={(e) => set({exclude: (e.target as HTMLInputElement).value})}
                        />
                    </Row>
                </>
            )}
            {m.kind === "entities" && (
                <>
                    <Row label="Entities" help={cat.inputs[`menu_${n}_entities`]?.description}>
                        <EntityPicker value={m.entities} onChange={(v) => set({entities: v})} />
                    </Row>
                    <Row label="Follow the room" help={cat.inputs[`menu_${n}_follow_room`]?.description}>
                        <Toggle on={m.followRoom} onChange={(v: boolean) => set({followRoom: v})} label="Follow the room" />
                    </Row>
                </>
            )}
            {m.kind === "rooms" && (
                <Row label="Rooms" help={cat.inputs[`menu_${n}_areas`]?.description}>
                    <div class="area-choices">
                        {areas.length === 0 && <span class="muted small">No rooms in Home Assistant.</span>}
                        {areas.map(([id, name]) => (
                            <label class="area-choice t-small">
                                <input
                                    type="checkbox"
                                    checked={m.areas.includes(id)}
                                    onChange={(e) => set({areas: (e.target as HTMLInputElement).checked ? [...m.areas, id] : m.areas.filter((a) => a !== id)})}
                                />
                                {name}
                            </label>
                        ))}
                    </div>
                </Row>
            )}
            {m.kind === "rooms" && <p class="small muted key-does">A pick sets the room helper (under Screen); line 1 then shows that room.</p>}
            {m.key === "none" && <p class="small muted key-does">Pick the key that shows it.</p>}
        </details>
    );
}

/** Every menu, and the menu timeout. */
function MenusEditor({
    draft,
    base,
    cat,
    areaNames,
    open,
    setOpen,
    edit,
}: {
    draft: RemoteConfig;
    base: RemoteConfig;
    cat: RemoteCatalogueJson;
    areaNames: Readonly<Record<string, string>>;
    open: number | null;
    setOpen: (n: number | null) => void;
    edit: (fn: (c: RemoteConfig) => void) => void;
}) {
    const timeout = cat.inputs.menu_timeout;
    const shadow = (n: number) => {
        const m = draft.menus[n - 1];
        if (m.key === "none") return 0;
        return draft.menus.findIndex((x, i) => i < n - 1 && x.key === m.key && menuHasContent(x)) + 1;
    };
    return (
        <div class="settings menus">
            {timeout && (
                <div class="card setting-group menu-timeout">
                    <div class={`edit-row setting${!same(draft.settings.menu_timeout, timeout.default) ? " changed" : ""}`}>
                        <div class="edit-label t-small" title={timeout.description}>
                            {timeout.name}
                        </div>
                        <div class="edit-value">
                            <SettingControl
                                input={timeout}
                                value={draft.settings.menu_timeout}
                                onChange={(v) =>
                                    edit((c) => {
                                        c.settings.menu_timeout = v;
                                    })
                                }
                            />
                        </div>
                    </div>
                    <p class="small muted key-does">
                        A key with a menu shows it instead of its command, and instead of its action unless the menu runs that first. Up, Down, OK and Cancel
                        move around it; Page Up and Down turn its pages.
                    </p>
                </div>
            )}
            {draft.menus.map((m, i) => (
                <MenuCard
                    key={i + 1}
                    n={i + 1}
                    m={m}
                    base={base.menus[i]}
                    cat={cat}
                    areaNames={areaNames}
                    shadowedBy={shadow(i + 1)}
                    open={open === i + 1}
                    onToggle={(isOpen) => setOpen(isOpen ? i + 1 : open === i + 1 ? null : open)}
                    edit={edit}
                />
            ))}
        </div>
    );
}

function RemoteBackups({id, cat, onLoad}: {id: string; cat: RemoteCatalogueJson; onLoad: (c: RemoteConfig) => void}) {
    const [list, setList] = useState<{at: string; inputs: Record<string, unknown>}[] | null>(null);
    useEffect(() => {
        loadRemoteBackups(id).then(setList, () => setList([]));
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
                        <button type="button" class="btn small" onClick={() => onLoad(readRemoteConfig(b.inputs, asRules(cat)))}>
                            Load into the editor
                        </button>
                    </li>
                ))}
            </ul>
        </details>
    );
}

/**
 * Says when Home Assistant has no c4_remote yet, or another copy of it, with an install of Studio's (an older one is
 * kept), and the earlier copies Studio has kept, to put one back.
 */
function RemoteBlueprintBanner({needed}: {needed: boolean}) {
    const [busy, setBusy] = useState(false);
    const earlier = useEarlierCopies("c4_remote");
    const b = remoteBlueprint.value;
    if (!b || b.same) return null;
    const missing = !b.readable;
    const install = async () => {
        const ok = await confirmIt({
            title: "Install Studio's c4_remote blueprint?",
            body: `This ${missing ? "adds" : "replaces"} blueprints/automation/${b.path} in Home Assistant${missing ? "" : " with the copy"} from Control4 Studio ${b.bundledVersion}, and reloads automations.${missing ? "" : " Every c4_remote automation then runs on it. The copy it replaces is kept, and can be put back."}`,
            confirm: "Install",
            danger: !missing,
        });
        if (!ok) return;
        setBusy(true);
        const err = await installRemoteBlueprint();
        setBusy(false);
        toast(err ?? "c4_remote installed; automations reloaded", err ? "error" : "ok");
    };
    return (
        <div class={`banner ${missing ? (needed ? "warn" : "info") : "warn"} blueprint-banner`}>
            <span>
                {missing
                    ? `Home Assistant doesn't have Studio's c4_remote blueprint (or Studio can't read it)${needed ? ": install it before saving this remote." : "."}`
                    : `Home Assistant's c4_remote blueprint differs from the one Studio was built with (Control4 Studio ${b.bundledVersion}).`}
                {earlier.link}
            </span>
            <button type="button" class="btn small" onClick={install} disabled={busy}>
                {busy ? "Installing…" : "Install Studio's copy"}
            </button>
            {earlier.list}
        </div>
    );
}

/** For a remote still on the older remote blueprints: moving its set-up to c4_remote, to check here before saving. */
function MoveBanner({count, busy, onMove}: {count: number; busy: boolean; onMove: () => void}) {
    return (
        <div class="banner info blueprint-banner">
            <span>
                Set up with {count} automation{count === 1 ? "" : "s"} of the older remote blueprints. Move {count === 1 ? "it" : "them"} to one c4_remote
                automation: each key, menu and screen setting comes over as it is, for you to check here. Saving turns the older ones off; none is deleted.
            </span>
            <button type="button" class="btn small primary" onClick={onMove} disabled={busy}>
                {busy ? "Reading…" : "Move to c4_remote"}
            </button>
        </div>
    );
}

/** A move under way: what saving turns off, what doesn't move, and what works differently on c4_remote. */
function MovePanel({plan, onCancel}: {plan: MovePlan; onCancel: () => void}) {
    return (
        <section class="card move-card" aria-label="Moving to c4_remote">
            <div class="card-head">
                <h2>Moving to c4_remote</h2>
                <button type="button" class="btn small" onClick={onCancel}>
                    Cancel the move
                </button>
            </div>
            <p class="small muted">The page shows what the older automations do, as c4_remote. Check it, change what you like, then save.</p>
            <h3>Turned off when you save</h3>
            <ul class="move-list">
                {plan.replaces.map((a) => (
                    <li key={a.id}>{a.alias}</li>
                ))}
            </ul>
            {plan.left.length > 0 && (
                <>
                    <h3>Doesn't move</h3>
                    <LeftList left={plan.left} />
                </>
            )}
            {plan.changes.length > 0 && (
                <>
                    <h3>Works differently on c4_remote</h3>
                    <ul class="move-list">
                        {plan.changes.map((c) => (
                            <li key={c}>{c}</li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}

/** The page's shape while it is first read. */
function Skeleton() {
    return (
        <div class="page editing" aria-busy="true">
            <div class="page-head">
                <div>
                    <span class="skel skel-line skel-back" />
                    <span class="skel skel-title" />
                </div>
            </div>
            <div class="device-grid">
                <div class="card drawing-card">
                    <span class="skel skel-drawing" />
                </div>
                <div class="card">
                    {[1, 2, 3, 4].map((i) => (
                        <span class="skel skel-row" key={i} />
                    ))}
                </div>
            </div>
        </div>
    );
}

export function RemotePage({id}: {id: string}) {
    const [loaded, setLoaded] = useState<LoadedRemote | null>(remoteDetails.value[id] ?? null);
    const [draft, setDraft] = useState<RemoteConfig | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [changedThere, setChangedThere] = useState(false);
    const [saving, setSaving] = useState(false);
    const [restored, setRestored] = useState(false);
    const [selected, setSelected] = useState("screen");
    const [night, setNight] = useState(false);
    const [finding, setFinding] = useState(false);
    const [openMenu, setOpenMenu] = useState<number | null>(null);
    // a move from the older remote blueprints, until it is saved or cancelled
    const [moving, setMoving] = useState<MovePlan | null>(null);
    const [planning, setPlanning] = useState(false);
    const cat = remoteCatalogue.value;
    const rules = useMemo(() => (cat ? asRules(cat) : null), [cat]);
    // a key pressed on this remote: with Find on, it is selected
    const key = lastKey.value;
    const keyName = (button: string) => cat?.renamed[button] ?? button;
    useEffect(() => {
        if (finding && key && key.device === id) setSelected(keyName(key.button));
    }, [key?.at]);
    const draftRef = useRef<{draft: RemoteConfig | null; loaded: LoadedRemote | null}>({draft: null, loaded: null});
    draftRef.current = {draft, loaded};
    /** Whether a save is under way, and whether the page was read again meanwhile. */
    const savingRef = useRef(false);
    const missed = useRef(false);

    /** Shows `r`; keeps the draft if it has edits, else starts from `r` (or the edits kept in this browser for it). */
    const adopt = (r: LoadedRemote) => {
        // a save's own change comes back before its answer does: the page is read again once it is answered
        if (savingRef.current) {
            missed.current = true;
            return;
        }
        const cur = draftRef.current;
        const editing = !!cur.draft && !!cur.loaded && !same(cur.draft, cur.loaded.remote.config);
        if (editing && cur.loaded && cur.loaded.baseHash !== r.baseHash) {
            setChangedThere(true);
            return;
        }
        setLoaded(r);
        if (editing) {
            setMoving((m) => m && stillMovingRemote(m, r.remote));
            return;
        }
        let start = r.remote.config;
        let back = false;
        let move: MovePlan | null = null;
        try {
            const kept = JSON.parse(localStorage.getItem(draftKey(id)) ?? "null") as {baseHash: string; config: RemoteConfig; move?: MovePlan} | null;
            if (kept && kept.baseHash === r.baseHash && !same(kept.config, start)) {
                start = kept.config;
                back = true;
                move = kept.move ? stillMovingRemote(kept.move, r.remote) : null;
            }
        } catch {
            /* no storage: no draft */
        }
        setRestored(back);
        setMoving(move);
        setDraft(structuredClone(start));
    };
    /** Reads the page again. `fresh`: what is edited gives way to it, but for what was edited after `sent` was saved. */
    const load = (fresh = false, sent?: RemoteConfig) =>
        loadRemote(id).then(
            (r) => {
                if (fresh) {
                    setChangedThere(false);
                    setLoaded(r);
                    const now = draftRef.current.draft;
                    if (!sent || !now || same(now, sent)) setDraft(structuredClone(r.remote.config));
                    setRestored(false);
                    setMoving(null);
                } else adopt(r);
                setSaveError(null);
            },
            (e: Error) => setError(e.message),
        );
    useEffect(() => {
        setError(null);
        setSelected("screen");
        setChangedThere(false);
        setMoving(null);
        draftRef.current = {draft: null, loaded: null};
        const hit = remoteDetails.value[id];
        if (hit) adopt(hit);
        else {
            setLoaded(null);
            setDraft(null);
        }
        load();
        loadEntities();
    }, [id]);
    useEffect(() => {
        if (inventoryVersion.value > 0) load();
    }, [inventoryVersion.value]);

    const dirty = useMemo(() => !!loaded && !!draft && !same(draft, loaded.remote.config), [loaded, draft]);
    useEffect(() => {
        if (!loaded || !draft) return;
        try {
            if (dirty) localStorage.setItem(draftKey(id), JSON.stringify({baseHash: loaded.baseHash, config: draft, ...(moving ? {move: moving} : {})}));
            else localStorage.removeItem(draftKey(id));
        } catch {
            /* no storage */
        }
    }, [dirty, draft, moving, loaded?.baseHash]);
    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (dirty) e.preventDefault();
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    const save = async () => {
        if (!loaded || !draft || saving) return;
        setSaving(true);
        savingRef.current = true;
        missed.current = false;
        setSaveError(null);
        const sent = draft;
        const r = await saveRemote(
            id,
            draft,
            loaded.baseHash,
            moving?.replaces.map((a) => a.id),
        );
        savingRef.current = false;
        setSaving(false);
        if (!r.ok) {
            setSaveError(r.error);
            if (missed.current) loadRemote(id).then(adopt, () => {});
            return;
        }
        try {
            localStorage.removeItem(draftKey(id));
        } catch {
            /* fine */
        }
        const still = r.stillOn ?? [];
        const off = r.turnedOff?.length ?? 0;
        if (moving && still.length)
            toast(
                `Saved, but ${still.length} older automation${still.length === 1 ? "" : "s"} couldn't be turned off: ${still.map((x) => x.error).join("; ")}`,
                "error",
            );
        else if (moving) toast(`Moved: its c4_remote automation is made and running, and ${off} older automation${off === 1 ? "" : "s"} turned off`, "ok");
        else toast(r.created ? "Saved: its c4_remote automation is made and running" : "Saved", "ok");
        setMoving(null);
        await load(true, sent);
        loadAll();
    };
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && dirty) {
                e.preventDefault();
                save();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    if (error && !loaded) return <Empty>{error}</Empty>;
    if (!loaded || !draft || !cat || !rules) return <Skeleton />;
    const d: RemoteDetail = loaded.remote;
    const profile = d.profile;
    const keys = profile.rows.flat();
    const edit = (fn: (c: RemoteConfig) => void) =>
        setDraft((cur) => {
            if (!cur) return cur;
            const next = structuredClone(cur);
            fn(next);
            return next;
        });
    const discard = async () => {
        const title = moving ? "Cancel the move?" : "Discard your changes?";
        const body = moving ? "Nothing is saved, and the older automations keep running." : "The remote goes back to what Home Assistant has.";
        if (await confirmIt({title, body, confirm: moving ? "Cancel the move" : "Discard", danger: true})) {
            setDraft(structuredClone(d.config));
            setMoving(null);
            setSaveError(null);
        }
    };
    const startMove = async () => {
        const drop = {
            title: "Drop your changes?",
            body: "The move starts from the older automations: your unsaved changes here are dropped.",
            confirm: "Move",
            danger: true,
        };
        if (dirty && !(await confirmIt(drop))) return;
        setPlanning(true);
        try {
            const plan = await loadMovePlan(id);
            setDraft(structuredClone(plan.config));
            setMoving(plan);
            setRestored(false);
        } catch (e) {
            toast((e as Error).message, "error");
        }
        setPlanning(false);
    };

    // the screen follows the edits, and the players as Home Assistant reports them (live)
    const states: Record<string, EntityState> = Object.fromEntries(Object.entries(d.entities).map(([e, s]) => [e, {state: s.state, attributes: s.attributes}]));
    // a player the saved automation doesn't name yet (picked here, or a move's) is known by the entity list: whether it can mute
    for (const e of entities.value ?? [])
        states[e.entity_id] = {
            state: e.state,
            attributes: {
                ...states[e.entity_id]?.attributes,
                brightness: e.brightness,
                ...(e.supported_features !== undefined ? {supported_features: e.supported_features} : {}),
            },
        };
    const dark = profile.textColour ? night : undefined;
    const look = screenLook({profile, settings: draft.settings, states, area: d.area, areaName: (a) => d.areaNames[a] ?? null, dark});
    const behaviours = Object.fromEntries(keys.map((k) => [k.key, keyBehaviour(draft, rules, k.key, states)]));
    const titles = Object.fromEntries(keys.map((k) => [k.key, effectText(behaviours[k.key].effect, draft, keys)]));
    const idle = new Set(keys.filter((k) => behaviours[k.key].effect.kind === "nothing").map((k) => k.key));
    const current = keys.find((k) => k.key === selected);
    const changes = dirty ? changeCount(draft, d.config) : 0;
    const playerKeys = (cat.sections.find((s) => s.key === "remote_section")?.inputs ?? []).filter((k) => k !== "remote");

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
                    {d.automation && meta.value?.mode === "live" && (
                        <a class="btn" href={`/config/automation/edit/${encodeURIComponent(d.automation.id)}`} target="_top">
                            <Icon name="external" size={16} /> Open in Home Assistant
                        </a>
                    )}
                </div>
            </div>
            <RemoteBlueprintBanner needed={!d.automation} />
            {!d.automation && d.older.length > 0 && !moving && <MoveBanner count={d.older.length} busy={planning} onMove={startMove} />}
            <div class="chips head-chips">
                {d.automation ? (
                    <Chip tone={d.automation.enabled ? "ok" : "warn"}>
                        {d.automation.alias}
                        {d.automation.enabled ? "" : " (turned off)"}
                    </Chip>
                ) : (
                    <Chip tone="muted">Not on c4_remote yet: Save makes its automation</Chip>
                )}
                {d.older.map((a) => (
                    <Chip tone={a.enabled ? "warn" : "muted"}>
                        {a.blueprint}: {a.alias}
                        {a.enabled ? "" : " (turned off)"}
                    </Chip>
                ))}
                {/* a remote only the older blueprints set up: the move banner, or the move under way, says so */}
                {d.problems
                    .filter((p) => d.automation || !d.older.length || !p.startsWith(OLDER_ONLY))
                    .map((p) => (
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
            {moving && <MovePanel plan={moving} onCancel={discard} />}
            <div class="device-grid">
                <div class="card drawing-card">
                    <div class="card-head">
                        <h2>In the hand</h2>
                        <button
                            type="button"
                            class={`btn small${finding ? " primary" : ""}`}
                            aria-pressed={finding}
                            title="Press a key on the remote to pick it here"
                            onClick={() => setFinding(!finding)}
                        >
                            <Icon name="search" size={14} /> Find
                        </button>
                        {profile.textColour && (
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
                    <RemoteDrawing
                        profile={profile}
                        screen={look}
                        selected={selected}
                        onSelect={setSelected}
                        night={night && profile.textColour}
                        flash={key && key.device === id ? {key: keyName(key.button), at: key.at} : null}
                        titles={titles}
                        idle={idle}
                    />
                    {finding && <p class="note find-hint t-small">Press a key on the remote: it is picked here.</p>}
                    <p class="small muted">
                        Click a key to set it up, or the screen for what it shows. Keys that do nothing are drawn quieter.
                        {profile.textColour ? " Night dims the text as the Dark entity does." : ""}
                    </p>
                </div>
                {current ? (
                    <KeyEditor
                        key={current.key}
                        k={current}
                        keys={keys}
                        draft={draft}
                        rules={rules}
                        states={states}
                        edit={edit}
                        go={setSelected}
                        onMenu={(n) => {
                            setOpenMenu(n);
                            requestAnimationFrame(() => document.getElementById(`menu-${n}`)?.scrollIntoView({behavior: "smooth", block: "start"}));
                        }}
                    />
                ) : (
                    <ScreenEditor look={look} profile={profile} cat={cat} draft={draft} base={d.config} edit={edit} />
                )}
            </div>
            <h2 class="section-title">Remote settings</h2>
            <div class="settings">
                <SettingsSection title="Player" keys={playerKeys} cat={cat} draft={draft} base={d.config} edit={edit} open={!d.automation} />
                {d.automation && <RemoteBackups key={loaded.baseHash} id={id} cat={cat} onLoad={(c) => setDraft({...c, remote: d.id})} />}
            </div>
            <h2 class="section-title">Menus</h2>
            <MenusEditor draft={draft} base={d.config} cat={cat} areaNames={d.areaNames} open={openMenu} setOpen={setOpenMenu} edit={edit} />
            {(dirty || saveError || changedThere) && (
                <section class={`save-bar${saveError ? " failed" : ""}`} aria-label="Unsaved changes">
                    <span class="save-text t-label">
                        {saveError ? (
                            <>
                                <Icon name="alert" size={16} /> {saveError}
                            </>
                        ) : changedThere ? (
                            "Changed in Home Assistant while you were editing: reload to see it (your edits are dropped)"
                        ) : moving ? (
                            `Save to move it: ${moving.replaces.length} older automation${moving.replaces.length === 1 ? " is" : "s are"} turned off`
                        ) : d.automation ? (
                            `${changes} unsaved change${changes === 1 ? "" : "s"}`
                        ) : (
                            "Save to make this remote's c4_remote automation"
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
                    {dirty && (
                        <button type="button" class="btn" onClick={discard} disabled={saving}>
                            {moving ? "Cancel" : "Discard"}
                        </button>
                    )}
                    {dirty && (
                        <button type="button" class="btn primary" onClick={save} disabled={saving} title="Ctrl+S">
                            {saving ? "Saving…" : "Save"}
                        </button>
                    )}
                </section>
            )}
        </div>
    );
}
