// Copies control4-z2m's c4_device blueprint into blueprints/, at a tag, branch or commit, and records where it came
// from in blueprints/c4_device.source.json. The editor fills in that blueprint's inputs, so it moves to a new
// blueprint only through this script, and test/blueprint-source.test.ts fails when the copy was edited by hand.
//
//   node tools/sync-blueprint.mjs <ref>     e.g. v0.4.1
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const REPO = "home-controls/control4-z2m";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ref = process.argv[2];
if (!ref) {
    console.error("usage: node tools/sync-blueprint.mjs <ref>");
    process.exit(2);
}

const get = async (url, accept) => {
    const res = await fetch(url, {headers: {Accept: accept, "User-Agent": "control4-studio"}});
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res;
};

const commit = (await (await get(`https://api.github.com/repos/${REPO}/commits/${encodeURIComponent(ref)}`, "application/vnd.github+json")).json()).sha;
const text = await (await get(`https://raw.githubusercontent.com/${REPO}/${commit}/blueprints/c4_device.yaml`, "text/plain")).text();
const sha256 = createHash("sha256").update(text).digest("hex");

fs.writeFileSync(path.join(ROOT, "blueprints", "c4_device.yaml"), text);
fs.writeFileSync(path.join(ROOT, "blueprints", "c4_device.source.json"), `${JSON.stringify({repo: REPO, ref, commit, sha256}, null, 2)}\n`);
console.log(`blueprints/c4_device.yaml: ${REPO} ${ref} (${commit.slice(0, 12)}), sha256 ${sha256.slice(0, 12)}`);
