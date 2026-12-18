// The page: the Home Controls shell (Control4 Studio's logo and name, the Devices and Zigbee2MQTT tabs, status on the
// right, and Report a problem), then the device list, one device, one remote, Test this device for a device Studio can't
// set up yet, or the Zigbee2MQTT instances. At start it reads the list, the entities for the pickers, and listens to the live events.
// A page that throws while it draws shows what went wrong in its place (PageError), under the same top bar.
import {useEffect, useState} from "preact/hooks";
import {
    blueprint,
    connectEvents,
    devices,
    installBlueprint,
    liveConnected,
    loadAll,
    loadBlueprint,
    loadBlueprintCopies,
    loadEntities,
    loadError,
    loadGettingStarted,
    loadRemoteBlueprint,
    loadZ2m,
    meta,
    z2m,
} from "./api";
import {useEarlierCopies} from "./blueprint-copies";
import {DeviceList} from "./DeviceList";
import {DevicePage, draftKey as deviceDraftKey} from "./DevicePage";
import {DeviceTest} from "./DeviceTest";
import {DrawingDefs} from "./Drawing";
import {startSpeaksForBlueprint} from "./GettingStarted";
import {confirmIt} from "./kit/dialog";
import {useFamily} from "./kit/family";
import {Icon} from "./kit/icons";
import {route} from "./kit/route";
import {type NavItem, Pill, Shell, Splash} from "./kit/shell";
import {toast} from "./kit/toast";
import {PageError} from "./PageError";
import {RemotePage, draftKey as remoteDraftKey} from "./RemotePage";
import {openReport} from "./report-problem";
import {Zigbee2mqttPage} from "./Zigbee2mqttPage";

/** The tabs; Zigbee2MQTT counts the instances on an older control4-z2m release than the newest. */
const nav = (behind: number): NavItem[] => [
    {id: "devices", label: "Devices", icon: "list"},
    {id: "zigbee2mqtt", label: "Zigbee2MQTT", icon: "zigbee", badge: behind},
];

export function App({embedded}: {embedded: boolean}) {
    useEffect(() => {
        loadAll().then(() => {
            loadEntities().catch(() => {});
            loadBlueprint();
            loadRemoteBlueprint();
            loadBlueprintCopies();
            loadZ2m();
        });
        connectEvents();
    }, []);
    const links = useFamily();
    const [page, id] = route.value;
    const m = meta.value;
    // on the device list an open Getting started says what the blueprint's banner would (GettingStarted.tsx)
    const onList = page !== "zigbee2mqtt" && !((page === "device" || page === "remote" || page === "test") && id);
    return (
        <Shell
            app="control4"
            version={m?.version}
            nav={nav(z2m.value?.behind ?? 0)}
            page={page === "zigbee2mqtt" ? "zigbee2mqtt" : "devices"}
            links={links}
            embedded={embedded}
            right={
                <>
                    {m?.mode === "demo" && <Pill tone="warn" label="Demo house" title="Made-up devices, not your Home Assistant" />}
                    {m?.mode === "live" &&
                        (liveConnected.value ? (
                            <Pill ok label="Live" title="The LEDs follow the house as it changes" />
                        ) : (
                            <Pill tone="warn" label="Reconnecting" title="Live updates paused; reconnecting to the add-on" />
                        ))}
                    <button
                        type="button"
                        class="icon-btn"
                        aria-label="Refresh"
                        title="Read Home Assistant again"
                        onClick={() => {
                            loadAll();
                            loadEntities(true);
                            loadGettingStarted();
                        }}
                    >
                        <Icon name="refresh" size={18} />
                    </button>
                    <button
                        type="button"
                        class="icon-btn"
                        aria-label="Report a problem"
                        title="Report a problem: see what it would say, then open it on GitHub"
                        onClick={() => openReport()}
                    >
                        <Icon name="alert" size={18} />
                    </button>
                </>
            }
            banner={
                loadError.value ? (
                    <div class="banner bad">Cannot read Home Assistant: {loadError.value}</div>
                ) : onList && startSpeaksForBlueprint.value ? null : (
                    <BlueprintBanner />
                )
            }
        >
            <DrawingDefs />
            {page === "zigbee2mqtt" ? (
                <div class="route" key="zigbee2mqtt">
                    <PageError back>
                        <Zigbee2mqttPage />
                    </PageError>
                </div>
            ) : (
                <>
                    {!devices.value && !loadError.value && <Splash app="control4">Reading Home Assistant…</Splash>}
                    {devices.value && (
                        <div class="route" key={page === "device" || page === "remote" || page === "test" ? `${page}-${id}` : "devices"}>
                            <PageError
                                back={(page === "device" || page === "remote" || page === "test") && !!id}
                                draft={page === "device" && id ? deviceDraftKey(id) : page === "remote" && id ? remoteDraftKey(id) : undefined}
                            >
                                {page === "device" && id ? (
                                    <DevicePage id={id} />
                                ) : page === "remote" && id ? (
                                    <RemotePage id={id} />
                                ) : page === "test" && id ? (
                                    <DeviceTest id={id} />
                                ) : (
                                    <DeviceList />
                                )}
                            </PageError>
                        </div>
                    )}
                </>
            )}
        </Shell>
    );
}

/**
 * Says when Home Assistant's c4_device blueprint is not the one Studio was built with: which inputs differ, and an
 * install of Studio's copy (the old one is kept) on confirm. It lists the earlier copies Studio has kept, to put one
 * back (blueprint-copies.tsx).
 */
function BlueprintBanner() {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const earlier = useEarlierCopies("c4_device");
    const b = blueprint.value;
    if (!b || b.same) return null;
    if (!b.readable)
        return (
            <div class="banner info blueprint-banner">
                <span>
                    Studio can't read Home Assistant's c4_device blueprint, so it can't check that it matches its own (Control4 Studio {b.bundledVersion}).
                    {earlier.link}
                </span>
                {earlier.list}
            </div>
        );
    const install = async () => {
        const ok = await confirmIt({
            title: "Install Studio's c4_device blueprint?",
            body: `This replaces blueprints/automation/${b.path} in Home Assistant with the copy from Control4 Studio ${b.bundledVersion}, and reloads automations. Every c4_device automation then runs on it. The copy it replaces is kept, and can be put back.`,
            confirm: "Install",
            danger: true,
        });
        if (!ok) return;
        setBusy(true);
        const err = await installBlueprint();
        setBusy(false);
        toast(err ?? "Blueprint installed; automations reloaded", err ? "error" : "ok");
    };
    const list = (label: string, keys: string[]) =>
        keys.length > 0 && (
            <li>
                {label}: <code>{keys.join(", ")}</code>
            </li>
        );
    return (
        <div class="banner warn blueprint-banner">
            <span>
                Home Assistant's c4_device blueprint differs from the one Studio was built with (Control4 Studio {b.bundledVersion}).{" "}
                <button type="button" class="link-btn" onClick={() => setOpen(!open)}>
                    {open ? "Hide" : "What differs"}
                </button>
                {earlier.link}
            </span>
            {open && (
                <ul class="plain small">
                    {list("Only in Home Assistant's", b.onlyInstalled)}
                    {list("Only in Studio's", b.onlyBundled)}
                    {list("Different defaults", b.changedDefaults)}
                    {!b.onlyInstalled.length && !b.onlyBundled.length && !b.changedDefaults.length && <li>The same inputs; the rules differ.</li>}
                </ul>
            )}
            <button type="button" class="btn small" onClick={install} disabled={busy}>
                {busy ? "Installing…" : "Install Studio's copy"}
            </button>
            {earlier.list}
        </div>
    );
}
