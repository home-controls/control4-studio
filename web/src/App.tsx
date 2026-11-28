// The page: the Home Controls header (the kit's classes; the kit's Shell doesn't know this app yet), then the device
// list or one device.
import {useEffect} from "preact/hooks";
import {devices, loadAll, loadError, meta} from "./api";
import {DeviceList} from "./DeviceList";
import {DevicePage} from "./DevicePage";
import {Dialog} from "./kit/dialog";
import {Icon, Logo} from "./kit/icons";
import {MARKS} from "./kit/logos";
import {route} from "./kit/route";
import {Pill, Splash, ThemeButton} from "./kit/shell";
import {Toasts} from "./kit/toast";

export function App({embedded}: {embedded: boolean}) {
    useEffect(() => {
        loadAll();
    }, []);
    const [page, id] = route.value;
    const m = meta.value;
    return (
        <div class="shell app-control4">
            <header class="top">
                <div class="brand" title={m ? `Control4 Studio ${m.version}` : "Control4 Studio"}>
                    <Logo size={24} src={MARKS["home-controls"].mark} />
                    <span>Control4 Studio</span>
                </div>
                <nav class="tabs" aria-label="Pages">
                    <a href="#/devices" class={page !== "device" || !id ? "active" : ""}>
                        <Icon name="list" size={18} />
                        <span>Devices</span>
                    </a>
                </nav>
                <div class="top-right">
                    {m?.mode === "demo" && <Pill tone="warn" label="Demo house" title="Made-up devices, not your Home Assistant" />}
                    <button type="button" class="icon-btn" aria-label="Refresh" title="Read Home Assistant again" onClick={() => loadAll()}>
                        <Icon name="refresh" size={18} />
                    </button>
                    {!embedded && <ThemeButton />}
                </div>
            </header>
            {loadError.value && <div class="banner bad">Cannot read Home Assistant: {loadError.value}</div>}
            <main>
                {!devices.value && !loadError.value && <Splash logo={MARKS["home-controls"].mark}>Reading Home Assistant…</Splash>}
                {devices.value && (page === "device" && id ? <DevicePage id={id} /> : <DeviceList />)}
            </main>
            <Dialog />
            <Toasts />
        </div>
    );
}
