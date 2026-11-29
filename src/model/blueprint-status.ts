/** What the blueprint check (src/server/blueprint-check.ts) found, as the page reads it. */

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
