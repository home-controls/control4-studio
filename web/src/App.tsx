// The page: the Home Controls shell (Control4 Studio's logo and name, the Devices tab, status on the right), then the
// device list or one device.
import {useEffect} from "preact/hooks";
import {devices, loadAll, loadError, meta} from "./api";
import {DeviceList} from "./DeviceList";
import {DevicePage} from "./DevicePage";
import {useFamily} from "./kit/family";
import {Icon} from "./kit/icons";
import {route} from "./kit/route";
import {type NavItem, Pill, Shell, Splash} from "./kit/shell";

const NAV: NavItem[] = [{id: "devices", label: "Devices", icon: "list"}];

export function App({embedded}: {embedded: boolean}) {
    useEffect(() => {
        loadAll();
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
                    <Pill label="Read-only" icon="info" title="This version shows your set-up; editing comes later" />
                    <button type="button" class="icon-btn" aria-label="Refresh" title="Read Home Assistant again" onClick={() => loadAll()}>
                        <Icon name="refresh" size={18} />
                    </button>
                </>
            }
            banner={loadError.value && <div class="banner bad">Cannot read Home Assistant: {loadError.value}</div>}
        >
            {!devices.value && !loadError.value && <Splash app="control4">Reading Home Assistant…</Splash>}
            {devices.value && (page === "device" && id ? <DevicePage id={id} /> : <DeviceList />)}
        </Shell>
    );
}
