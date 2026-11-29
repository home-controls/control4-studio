// Copies control4-z2m's Home Assistant contract (its contract/home-assistant.json) into contract/control4-z2m.json,
// at a tag, branch or commit, and records where it came from in contract/control4-z2m.source.json. The contract is
// what the blueprints and packages may rely on from the extension and converter: its models, their event types, the
// keys its /set accepts, the events it publishes. The tests check them against it (test/contract.ts), so a blueprint
// that needs something new from control4-z2m moves to a newer contract only through this script, and
// test/contract-source.test.ts fails when the copy was edited by hand.
//
//   node tools/sync-contract.mjs <ref>     e.g. v0.4.2
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const REPO = "home-controls/control4-z2m";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ref = process.argv[2];
if (!ref) {
    console.error("usage: node tools/sync-contract.mjs <ref>");
    process.exit(2);
}

const get = async (url, accept) => {
    const res = await fetch(url, {headers: {Accept: accept, "User-Agent": "control4-studio"}});
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return res;
};

const commit = (await (await get(`https://api.github.com/repos/${REPO}/commits/${encodeURIComponent(ref)}`, "application/vnd.github+json")).json()).sha;
const text = await (await get(`https://raw.githubusercontent.com/${REPO}/${commit}/contract/home-assistant.json`, "text/plain")).text();
JSON.parse(text);
const sha256 = createHash("sha256").update(text).digest("hex");

fs.mkdirSync(path.join(ROOT, "contract"), {recursive: true});
fs.writeFileSync(path.join(ROOT, "contract", "control4-z2m.json"), text);
fs.writeFileSync(path.join(ROOT, "contract", "control4-z2m.source.json"), `${JSON.stringify({repo: REPO, ref, commit, sha256}, null, 2)}\n`);
console.log(`contract/control4-z2m.json: ${REPO} ${ref} (${commit.slice(0, 12)}), sha256 ${sha256.slice(0, 12)}`);
