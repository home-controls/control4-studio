// What a device's or a remote's page says of the device itself, as chips in its header: its battery, when Zigbee2MQTT
// last heard from it and how well, each only where Zigbee2MQTT gives it (src/model/device-health.ts). Offline and a low
// battery are among its problems, which the header shows before these.
import {batteryLow, type DeviceHealth} from "../../src/model/device-health";
import {ago, dayClock, isoToTs} from "./kit/format";
import {Chip} from "./kit/ui";

export function HealthChips({health}: {health: DeviceHealth}) {
    const seen = isoToTs(health.lastSeen);
    return (
        <>
            {health.battery !== undefined && !batteryLow(health) && (
                <Chip tone="muted" icon="battery" title="Its battery, as it last reported it">
                    Battery {health.battery} %
                </Chip>
            )}
            {seen !== undefined && (
                // the time ago counts on by itself; the time is as of when the page was read
                <Chip tone="muted" icon="clock" title={`Zigbee2MQTT last heard from it at ${dayClock(seen)}, as of when this page was read`}>
                    Last seen {ago(seen)}
                </Chip>
            )}
            {health.linkQuality !== undefined && (
                <Chip tone="muted" icon="signal" title="How well its last message was heard, 0 to 255 (Zigbee2MQTT's linkquality)">
                    Link quality {health.linkQuality}
                </Chip>
            )}
        </>
    );
}
