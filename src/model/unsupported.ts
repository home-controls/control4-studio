/** A Control4 device Studio can't set up (src/server/unsupported.ts lists them). */
export interface UnsupportedDevice {
    id: string;
    name: string;
    area: string | null;
    /** Its model_id in Home Assistant: C4-Zigbee while control4-z2m can't name it. */
    model: string;
    /** The model its check-in named, for a C4-Zigbee device that has checked in; else null. */
    reportedModel: string | null;
    /** Why Studio can't set it up, and what to do, in plain words. */
    why: string;
    /** Whether Test this device can test it: it is in Zigbee2MQTT, where Studio can ask it questions and hear its buttons. */
    testable: boolean;
}
