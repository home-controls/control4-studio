// Builds the add-on's app/ folder, which is committed so Home Assistant builds the add-on without Node tools:
// the web page (Vite, from web/), the server (esbuild, from src/server/) and the blueprints it reads (c4_device,
// c4_remote and c4_kp_led_notify, which it edits automations of, and the older remote blueprints).
//
//   node tools/build.mjs
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

import {build} from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "control4_studio", "app");
const version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;

execFileSync(process.execPath, [path.join(ROOT, "web", "src", "kit", "check.mjs")], {stdio: "inherit"});
const vite = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
execFileSync(process.execPath, [vite, "build", "--config", path.join(ROOT, "web", "vite.config.ts"), "--logLevel", "warn"], {stdio: "inherit"});

await build({
    entryPoints: [path.join(ROOT, "src", "server", "main.ts")],
    outfile: path.join(APP, "server.mjs"),
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    define: {__VERSION__: JSON.stringify(version)},
    // yaml is CommonJS and requires node built-ins; an ESM bundle needs a require for them.
    banner: {
        js: [
            "// Built by tools/build.mjs from src/server/; do not edit.",
            'import {createRequire as __cr} from "node:module";',
            "const require = __cr(import.meta.url);",
        ].join("\n"),
    },
    logLevel: "warning",
});
for (const blueprint of ["c4_device.yaml", "c4_remote.yaml", "c4_kp_led_notify.yaml"])
    fs.copyFileSync(path.join(ROOT, "blueprints", blueprint), path.join(APP, blueprint));
// The older remote blueprints c4_remote replaces: moving a remote reads their defaults when Home Assistant's copy can't be read.
const OLDER = path.join(APP, "older");
fs.rmSync(OLDER, {recursive: true, force: true});
fs.mkdirSync(OLDER);
for (const blueprint of fs.readdirSync(path.join(ROOT, "blueprints")).filter((f) => /^c4_sr2[56]0_.+\.yaml$/.test(f)))
    fs.copyFileSync(path.join(ROOT, "blueprints", blueprint), path.join(OLDER, blueprint));
console.log(`control4_studio/app: Control4 Studio ${version}`);
