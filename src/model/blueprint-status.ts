/** What the blueprint check (src/server/blueprint-check.ts) found, and a blueprint's earlier copies, as the page reads them. */

/** The blueprints Studio edits automations of, and installs: a device's, a remote's, and the LED alerts'. */
export type StudioBlueprint = "c4_device" | "c4_remote" | "c4_kp_led_notify";

/** What the check found. */
export interface BlueprintStatus {
    /** The blueprint's path under blueprints/automation, as Home Assistant knows it. */
    path: string;
    /** Whether the installed text could be read (it needs the add-on's homeassistant_config map). */
    readable: boolean;
    same: boolean;
    installedHash?: string;
    bundledHash: string;
    /** The Control4 Studio version whose blueprint Studio's copy is (blueprints/c4_device.yaml). */
    bundledVersion: string;
    onlyInstalled: string[];
    onlyBundled: string[];
    changedDefaults: string[];
}

/** An earlier copy of a blueprint, kept when an install or a put-back replaced it (src/server/blueprint-backups.ts). */
export interface BlueprintCopy {
    /** When it was replaced (ISO time): what a put-back names it by. */
    at: string;
    /** Whether Home Assistant has this copy now: nothing to put back. */
    current: boolean;
    /** Whether it is Studio's copy. */
    studios: boolean;
    /** Against Studio's copy: the inputs only this copy has, the ones only Studio's has, and the defaults that differ. */
    onlyCopy: string[];
    onlyStudio: string[];
    changedDefaults: string[];
}

/** A blueprint's earlier copies, newest first, and its path under blueprints/automation. */
export interface BlueprintCopies {
    path: string;
    backups: BlueprintCopy[];
}
