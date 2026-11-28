// The page: the Home Controls shell (Control4 Studio's logo and name, the Devices tab, status on the right), then the
// device list or one device. At start it reads the list, the entities for the pickers, and listens to the live events.
import {useEffect} from "preact/hooks";
import {connectEvents, devices, liveConnected, loadAll, loadEntities, loadError, meta} from "./api";
import {DeviceList} from "./DeviceList";
import {DevicePage} from "./DevicePage";
import {DrawingDefs} from "./Drawing";
import {useFamily} from "./kit/family";
import {Icon} from "./kit/icons";
import {route} from "./kit/route";
import {type NavItem, Pill, Shell, Splash} from "./kit/shell";

const NAV: NavItem[] = [{id: "devices", label: "Devices", icon: "list"}];

export function App({embedded}: {embedded: boolean}) {
    useEffect(() => {
        loadAll().then(() => loadEntities().catch(() => {}));
        connectEvents();
    }, []);
    const links = useFamily();
    const [page, id] = route.value;
    const m = meta.value;
    return (
        <Shell
            app="control4"
            version={m?.version}
            nav={NAV}
            page="devices"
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
                        }}
                    >
                        <Icon name="refresh" size={18} />
                    </button>
                </>
            }
            banner={loadError.value && <div class="banner bad">Cannot read Home Assistant: {loadError.value}</div>}
        >
            <DrawingDefs />
            {!devices.value && !loadError.value && <Splash app="control4">Reading Home Assistant…</Splash>}
            {devices.value && (
                <div class="route" key={page === "device" ? `device-${id}` : "devices"}>
                    {page === "device" && id ? <DevicePage id={id} /> : <DeviceList />}
                </div>
            )}
        </Shell>
    );
}
