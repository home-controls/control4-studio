// The paths Claude never merges on its own (tools/guarded-paths.mjs, .github/guarded-paths.txt): a pull request that
// touches one waits for the maintainer, except the release pull request's version lines.
import fs from "node:fs";
import path from "node:path";

import {describe, expect, it} from "vitest";

import {guardedFiles, isGuarded, onlyVersionChanged, parseList, VERSION_ONLY} from "../tools/guarded-paths.mjs";

const ROOT = path.resolve(__dirname, "..");
const patterns = parseList(fs.readFileSync(path.join(ROOT, ".github", "guarded-paths.txt"), "utf8"));

describe("the guarded paths", () => {
    it("guards the workflows, the release tooling, the agents' rules and the list itself", () => {
        for (const f of [
            ".github/workflows/ci.yml",
            ".github/workflows/claude-review.yml",
            ".github/guarded-paths.txt",
            ".github/CODEOWNERS",
            "CLAUDE.md",
            "tools/release_info.py",
            "tools/release-plan.mjs",
            "tools/start-held-runs.mjs",
            "tools/privacy-check.mjs",
            "tools/guarded-paths.mjs",
            "control4_studio/Dockerfile",
            "control4_studio/config.yaml",
        ]) {
            expect(isGuarded(f, patterns), f).toBe(true);
        }
    });

    it("leaves ordinary code, tests, docs and the build alone", () => {
        for (const f of [
            "src/server/live.ts",
            "web/src/App.tsx",
            "test/live.test.ts",
            "docs/plans/autonomy.md",
            "control4_studio/app/server.mjs",
            "control4_studio/CHANGELOG.md",
            "tools/gen-c4-device.mjs",
            "blueprints/c4_device.yaml",
            "README.md",
        ]) {
            expect(isGuarded(f, patterns), f).toBe(false);
        }
    });

    it("reads a folder's /** as everything under it, and * within one name only", () => {
        const [folder, star] = parseList("a/**\nb/*.yml\n");
        expect(folder.test("a/x")).toBe(true);
        expect(folder.test("a/x/y")).toBe(true);
        expect(folder.test("ab/x")).toBe(false);
        expect(star.test("b/ci.yml")).toBe(true);
        expect(star.test("b/x/ci.yml")).toBe(false);
    });
});

describe("the release pull request's exception", () => {
    const diff = (...lines: string[]) => ["--- a/f", "+++ b/f", "@@ -3 +3 @@", ...lines].join("\n");

    it("lets config.yaml, package.json and package-lock.json through when only their version lines changed", () => {
        const diffs: Record<string, string> = {
            "control4_studio/config.yaml": diff('-version: "0.8.4"', '+version: "0.9.0"'),
            "package.json": diff('-  "version": "0.8.4",', '+  "version": "0.9.0",'),
            "package-lock.json": diff('-  "version": "0.8.4",', '+  "version": "0.9.0",', '-      "version": "0.8.4",', '+      "version": "0.9.0",'),
        };
        expect(guardedFiles(Object.keys(diffs), patterns, (f) => diffs[f])).toEqual([]);
    });

    it("guards them again as soon as another line changes", () => {
        const d = diff('-version: "0.8.4"', '+version: "0.9.0"', "-image: x", "+image: y");
        expect(onlyVersionChanged(d, VERSION_ONLY["control4_studio/config.yaml"])).toBe(false);
        expect(guardedFiles(["control4_studio/config.yaml"], patterns, () => d)).toEqual(["control4_studio/config.yaml"]);
    });

    it("guards them when there is no diff to read", () => {
        expect(guardedFiles(["package.json", "src/a.ts"], patterns)).toEqual(["package.json"]);
    });
});
