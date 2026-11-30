// The pre-release channel Home Assistant follows (tools/ha-channels.mjs): the add-on's version becomes the
// candidate's own, and the add-on and the repository say they are the pre-release channel.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {PRERELEASE_SUFFIX, prereleaseFiles} from "../tools/ha-channels.mjs";

const ROOT = path.resolve(__dirname, "..");
const config = fs.readFileSync(path.join(ROOT, "control4_studio", "config.yaml"), "utf8");
const repository = fs.readFileSync(path.join(ROOT, "repository.yaml"), "utf8");

describe("the pre-release channel", () => {
    it("gives the add-on the candidate's own version and marks both names, changing nothing else", () => {
        const out = prereleaseFiles("0.5.0-rc3", config, repository);
        expect(out.config).toMatch(/^version: "0\.5\.0-rc3"$/m);
        expect(out.config).toMatch(/^name: Control4 Studio \(pre-releases\)$/m);
        expect(out.repository).toMatch(/^name: Control4 Studio \(pre-releases\)$/m);
        const rest = (text: string) => text.split("\n").filter((l) => !/^(name|version): /.test(l));
        expect(rest(out.config)).toEqual(rest(config));
        expect(rest(out.repository)).toEqual(rest(repository));
    });

    it("keeps the add-on's slug, so it is the same add-on on either channel", () => {
        expect(prereleaseFiles("0.5.0", config, repository).config).toMatch(/^slug: control4_studio$/m);
    });

    // Home Assistant pulls <image>:<version>, both as config.yaml states them; the release workflow pushes
    // ghcr.io/<owner>/<arch>-<name>:<the version it publishes>, and hands that same version to prereleaseFiles
    it("leaves the image's name alone, so a candidate is pulled by its own version and a release by the same tag on either channel", () => {
        const pulled = (text: string, arch: string) =>
            `${/^image: *(\S+)$/m.exec(text)?.[1].replace("{arch}", arch)}:${/^version: *"([^"]+)"$/m.exec(text)?.[1]}`;
        const stable = config.replace(/^version: .+$/m, 'version: "0.8.0"');
        expect(pulled(prereleaseFiles("0.8.0-rc1", stable, repository).config, "aarch64")).toBe("ghcr.io/home-controls/aarch64-control4-studio:0.8.0-rc1");
        for (const arch of ["amd64", "aarch64"]) {
            expect(pulled(stable, arch)).toBe(`ghcr.io/home-controls/${arch}-control4-studio:0.8.0`);
            expect(pulled(prereleaseFiles("0.8.0", stable, repository).config, arch)).toBe(pulled(stable, arch));
        }
    });

    it("marks a name once, however often it runs", () => {
        const once = prereleaseFiles("0.5.0-rc3", config, repository);
        const twice = prereleaseFiles("0.5.0", once.config, once.repository);
        expect(twice.repository.split(PRERELEASE_SUFFIX)).toHaveLength(2);
        expect(twice.config).toMatch(/^version: "0\.5\.0"$/m);
    });

    it("takes only a release or release candidate version", () => {
        for (const bad of ["0.5", "v0.5.0", "0.5.0-beta1", "0.5.0-rc0", '0.5.0"\nimage: x']) expect(() => prereleaseFiles(bad, config, repository)).toThrow();
    });
});
