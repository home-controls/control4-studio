// Home Assistant's add-on store installs what a git branch of this repository says, never a GitHub release, so the
// release workflow publishes two branches for it to follow (.github/workflows/release.yml):
//   stable       the commit of each release
//   prerelease   the commit of each release and release candidate, plus one commit made here: the add-on's version
//                becomes the candidate's own (0.5.0-rc3), so Home Assistant offers each candidate as an update, and
//                the release after it (0.5.0 is newer than 0.5.0-rc3); the add-on and the repository say they are the
//                pre-release channel, as Home Assistant's docs ask of a repository added with "#<branch>".
// Home Assistant pulls the add-on's image as <config.yaml's image>:<config.yaml's version>. The image's name and the
// slug stay as they are, so the release workflow pushes one image per architecture and version, tagged with the same
// version it passes here: a candidate's own on prerelease, and a release's on both branches.
//
//   node tools/ha-channels.mjs prerelease <version>     rewrites control4_studio/config.yaml and repository.yaml
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG = path.join(ROOT, "control4_studio", "config.yaml");
const REPOSITORY = path.join(ROOT, "repository.yaml");

/** What the names end with on the pre-release channel. */
export const PRERELEASE_SUFFIX = " (pre-releases)";
const VERSION = /^\d+\.\d+\.\d+(-rc[1-9]\d*)?$/;

/** A YAML file's top-level `name:` with the pre-release suffix (once). */
function suffixed(text, file) {
    if (!/^name: .+$/m.test(text)) throw new Error(`${file} has no top-level name`);
    return text.replace(/^name: (.+?)\s*$/m, (_, name) => `name: ${name.endsWith(PRERELEASE_SUFFIX) ? name : name + PRERELEASE_SUFFIX}`);
}

/**
 * The add-on's config.yaml and repository.yaml as the pre-release channel has them for `version`: the version set,
 * both names marked. Everything else is left as it was.
 */
export function prereleaseFiles(version, config, repository) {
    if (!VERSION.test(version)) throw new Error(`"${version}" is not x.y.z or x.y.z-rcN`);
    if (!/^version: .+$/m.test(config)) throw new Error("config.yaml has no top-level version");
    return {
        config: suffixed(config.replace(/^version: .+$/m, `version: "${version}"`), "config.yaml"),
        repository: suffixed(repository, "repository.yaml"),
    };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
    const [what, version] = process.argv.slice(2);
    if (what !== "prerelease" || !version) {
        console.error("usage: node tools/ha-channels.mjs prerelease <version>");
        process.exit(2);
    }
    const out = prereleaseFiles(version, fs.readFileSync(CONFIG, "utf8"), fs.readFileSync(REPOSITORY, "utf8"));
    fs.writeFileSync(CONFIG, out.config);
    fs.writeFileSync(REPOSITORY, out.repository);
    console.log(`pre-release channel: ${version}`);
}
