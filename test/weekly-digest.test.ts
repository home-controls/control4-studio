// The weekly digest's text (tools/weekly-digest.mjs, .github/workflows/weekly-digest.yml): what a week's lists become.
import {describe, expect, it} from "vitest";

import type {Digest, DigestItem, DigestList} from "../tools/weekly-digest.mjs";
import {formatDigest, plain, weekTitle} from "../tools/weekly-digest.mjs";

const REPO = "home-controls/control4-studio";
const since = new Date("2026-12-14T07:07:00Z");
const until = new Date("2026-12-21T07:07:00Z");

const list = (items: DigestItem[], total = items.length): DigestList => ({items, total, search: `https://github.com/${REPO}/issues?q=x`});
const item = (number: number, title: string, more: Partial<DigestItem> = {}): DigestItem => ({number, title, labels: [], isPr: false, ...more});

function week(more: Partial<Digest> = {}): Digest {
    return {
        repo: REPO,
        defaultBranch: "main",
        since,
        until,
        merged: list([]),
        releases: [],
        waiting: [],
        opened: list([]),
        closed: list([]),
        needsMaintainer: list([]),
        needsInfo: list([]),
        ...more,
    };
}

/** The lines of one section of the body, from its heading to the next. */
function section(body: string, heading: string): string[] {
    const lines = body.split("\n");
    const start = lines.findIndex((l) => l.startsWith(heading));
    expect(start, heading).toBeGreaterThanOrEqual(0);
    const end = lines.findIndex((l, i) => i > start && (l.startsWith("## ") || l.startsWith("**")));
    return lines.slice(start + 1, end < 0 ? undefined : end).filter(Boolean);
}

describe("the weekly digest", () => {
    it("is titled by the first day of the week it covers", () => {
        expect(weekTitle(since)).toBe("Week of 2026-12-14");
        expect(formatDigest(week()).title).toBe("Week of 2026-12-14");
    });

    it("says Nothing under every heading of a quiet week", () => {
        const {body} = formatDigest(week());
        expect(body).toContain(`What happened in ${REPO} from 2026-12-14 to 2026-12-21 (UTC)`);
        for (const heading of ["## Merged (0)", "## Released (0)", "## Issues opened (0)", "## Issues closed (0)", "**Deployments to approve**"]) {
            expect(section(body, heading), heading).toEqual(["Nothing."]);
        }
    });

    it("lists what was merged, and where a pull request went other than main", () => {
        const merged = list([
            item(140, "Release 0.9.0", {isPr: true, base: "main"}),
            item(135, "Audit: weekly", {isPr: true, base: "feature-autonomy", labels: ["autonomy"]}),
        ]);
        expect(section(formatDigest(week({merged})).body, "## Merged (2)")).toEqual([
            "- #140 Release 0.9.0",
            "- #135 Audit: weekly (autonomy), into feature-autonomy",
        ]);
    });

    it("lists releases and release candidates with their day", () => {
        const releases = [
            {
                tag: "v0.9.0-rc1",
                name: "Control4 Studio 0.9.0-rc1 (release candidate)",
                url: "https://x/rc1",
                prerelease: true,
                published: "2026-12-15T10:00:00Z",
            },
            {tag: "v0.9.0", name: "", url: "https://x/rel", prerelease: false, published: "2026-12-17T10:00:00Z"},
        ];
        expect(section(formatDigest(week({releases})).body, "## Released (2)")).toEqual([
            "- [Control4 Studio 0.9.0-rc1 (release candidate)](https://x/rc1), release candidate, 2026-12-15",
            "- [v0.9.0](https://x/rel), 2026-12-17",
        ]);
    });

    it("puts what waits for the maintainer first: deployments, then needs-maintainer, then needs-info", () => {
        const {body} = formatDigest(
            week({
                waiting: [{name: "Release", ref: "v0.9.0-rc1", url: "https://x/run", since: "2026-12-20T09:00:00Z"}],
                needsMaintainer: list([item(141, "Touches release.yml", {isPr: true, labels: ["needs-maintainer"]})]),
                needsInfo: list([item(99, "Remote does nothing", {labels: ["bug", "needs-info"]})]),
            }),
        );
        expect(body.indexOf("## Waiting for the maintainer")).toBeLessThan(body.indexOf("## Merged"));
        expect(section(body, "**Deployments to approve**")).toEqual(["- [Release: v0.9.0-rc1](https://x/run), waiting since 2026-12-20"]);
        expect(section(body, "**Labelled `needs-maintainer`:**")).toEqual(["- #141 Touches release.yml (needs-maintainer), pull request"]);
        expect(section(body, "**Labelled `needs-info`**")).toEqual(["- #99 Remote does nothing (bug, needs-info)"]);
    });

    it("says how an issue was closed when it wasn't done, and which opened ones are closed already", () => {
        const {body} = formatDigest(
            week({
                opened: list([item(150, "Crash on save", {closed: true}), item(151, "Slow list")]),
                closed: list([item(150, "Crash on save", {stateReason: "completed"}), item(120, "Old idea", {stateReason: "not_planned"})]),
            }),
        );
        expect(section(body, "## Issues opened (2)")).toEqual(["- #150 Crash on save, closed since", "- #151 Slow list"]);
        expect(section(body, "## Issues closed (2)")).toEqual(["- #150 Crash on save", "- #120 Old idea, not planned"]);
    });

    it("says how many more there are when a list was cut short, with where to see them all", () => {
        const opened = list([item(1, "One")], 130);
        expect(section(formatDigest(week({opened})).body, "## Issues opened (130)")).toEqual([
            "- #1 One",
            `- …and 129 more: https://github.com/${REPO}/issues?q=x`,
        ]);
    });

    it("keeps someone else's title on one line and mentions nobody", () => {
        expect(plain("Ping @someone about\nthis  ")).toBe("Ping @​someone about this");
        expect(plain("an email-like a@b stays readable")).toBe("an email-like a@​b stays readable");
        expect(plain(undefined)).toBe("");
        const {body} = formatDigest(week({opened: list([item(7, "Ask @maintainer\nnow")])}));
        expect(body).not.toMatch(/@[A-Za-z0-9]/);
    });
});
