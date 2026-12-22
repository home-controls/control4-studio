/**
 * Takes private data out of a problem report before anyone sees it (Report a problem: src/server/report.ts and the
 * page's web/src/report-problem.tsx). The person reads every word of what is left and can change it before it goes.
 *
 * - Names Home Assistant knows become a kind and a number: `device 1`, `area 2`, `entity 3`, `person 1`. The number is
 *   the name's place in the list it came from, so the server and the page give a name the same one, and one name is
 *   always the same label within a report. A name's other spellings (an entity's id and its friendly name, an area's
 *   name and its id) share its label.
 * - A Zigbee IEEE address keeps only its last four hex digits (`0x…1a2b`), enough to tell two devices apart in a report.
 * - IP addresses, MAC addresses, web addresses, email addresses, host names and anything that looks like a secret (a
 *   `Bearer` token, a JWT, a long run of hex or of mixed-case letters and digits, `password=…`) are removed, each leaving
 *   a word in brackets that says what was there: `[ip]`, `[url]`, `[token]`.
 * - A home folder's owner (`/home/<name>/`, `/Users/<name>/`, and Windows' `Users\<name>` on a drive) becomes `[user]`.
 *
 * Studio's own words (Home Assistant, Zigbee2MQTT, control4-z2m, the blueprints' names) are never taken for a name, so
 * an area called Home leaves "Home Assistant" as it is.
 */

/** The kinds of name a report replaces, in the order a name two of them share is labelled. */
export const NAME_KINDS = ["person", "area", "device", "entity"] as const;
export type NameKind = (typeof NAME_KINDS)[number];

/**
 * The names Home Assistant knows, by kind: each entry is one thing's names (its id, its own name, the name it was
 * given), any of them missing. Its place in the list is its number.
 */
export type KnownNames = Partial<Record<NameKind, (string | null | undefined)[][]>>;

/** Each name and the label that replaces it, longest name first. */
export type NameTable = [name: string, label: string][];

/** Names shorter than this are left: two letters would take parts of ordinary words. */
const SHORTEST_NAME = 3;

/**
 * Words Studio's own messages use, which are never a person's, a room's or a device's name in a report, and the
 * folders a home folder's path starts with (a zone called Home leaves /home/ as it is).
 */
const OWN_WORDS = [
    "Home Assistant",
    "Control4 Studio",
    "control4-z2m",
    "Zigbee2MQTT",
    "Control4",
    "Zigbee",
    "MQTT",
    "Studio",
    "c4_device",
    "c4_remote",
    "c4_kp_led_notify",
    "/home/",
    "/Users/",
];

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A name matched as a whole: not inside a longer word or id. */
const whole = (alternatives: string) => `(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`;
const ownWord = (name: string) => OWN_WORDS.some((w) => w.toLowerCase() === name.toLowerCase());
/** Whether a name is worth replacing: long enough, not only digits and marks, not one of Studio's own words. */
const isName = (name: string) => name.length >= SHORTEST_NAME && /\p{L}/u.test(name) && !ownWord(name);

/** The table that replaces `known`: each thing's names get `<kind> <its number>`; a name two things share keeps its first label. */
export function nameTable(known: KnownNames): NameTable {
    const labels = new Map<string, [string, string]>();
    for (const kind of NAME_KINDS) {
        (known[kind] ?? []).forEach((names, i) => {
            for (const raw of names) {
                const name = raw?.trim().replace(/\s+/g, " ");
                if (!name || !isName(name) || labels.has(name.toLowerCase())) continue;
                labels.set(name.toLowerCase(), [name, `${kind} ${i + 1}`]);
            }
        });
    }
    return [...labels.values()].sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]));
}

/** The top-level domains a host name in a report ends in (the short ones that are also words are left out). */
const TLDS = "com|net|org|io|dev|app|cloud|local|lan|internal|localdomain|arpa|casa|info|biz|co|uk|de|nl|fr|eu|ca|au|ch|se|dk|fi|es|pl|nz|xyz|online|site|tech";
const HEX4 = "[0-9a-f]{1,4}";
const V4 = "(?:\\d{1,3}\\.){3}\\d{1,3}";
/** What a secret's key ends in, with whatever it starts with: `password`, `mqtt_password`, `SUPERVISOR_TOKEN`, `x-api-key`. */
const SECRET_KEY = "(?<![a-z0-9])((?:[a-z0-9]+[_-]){0,3}(?:token|api[_-]?key|password|passwd|secret|auth))";

/** What is removed or shortened, in this order: a rule may leave text a later one would have misread. */
const RULES: [RegExp, string][] = [
    // a home folder names its owner
    [/(\/(?:home|Users)\/)[^/\s]+/g, "$1[user]"],
    [/(\b[A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s]+/gi, "$1[user]"],
    // secrets: an Authorization header's value, a JWT (Home Assistant's long-lived tokens are JWTs), a key's value
    [/\b(Bearer)\s+[\w.~+/=-]+/gi, "$1 [token]"],
    [/\b(Authorization\\?["']?\s*[:=]\s*\\?["']?(?:Basic|Digest))\s+[^"'\r\n]+/gi, "$1 [token]"],
    [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[token]"],
    // (a quoted value whole, with its spaces)
    [new RegExp(`${SECRET_KEY}(\\\\?["']?\\s*[:=]\\s*)(["'])(?:(?!\\3)[^\\r\\n])+\\3`, "gi"), "$1$2$3[token]$3"],
    [new RegExp(`${SECRET_KEY}(\\\\?["']?\\s*[:=]\\s*\\\\?["']?)[^\\s"',;}&]+`, "gi"), "$1$2[token]"],
    // addresses: web addresses (not a file's, which says where code is), email addresses
    [/\b(?!file:)[a-z][a-z0-9+.-]*:\/\/[^\s"'<>()[\]]+/gi, "[url]"],
    [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]"],
    // a Zigbee IEEE address keeps its last four hex digits, as Zigbee2MQTT writes it and as ZHA does (00:0f:…)
    [/\b0x[0-9a-f]{12}([0-9a-f]{4})\b/gi, "0x…$1"],
    [/\b(?:[0-9a-f]{2}:){6}([0-9a-f]{2}:[0-9a-f]{2})\b/gi, "…:$1"],
    [/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, "[mac]"],
    // IPv6 (in full, or shortened with ::, maybe ending in an IPv4 address), then IPv4, each with a port if it has one
    [
        new RegExp(
            `(?<![\\w:])(?:(?:${HEX4}:){7}${HEX4}|(?:${HEX4}:)+:(?:${HEX4}(?::${HEX4})*)?|::${HEX4}(?::${HEX4})*)(?::${V4})?(?:%\\w+)?(?::\\d{1,5})?(?!\\w|:[0-9a-f:]|\\.\\d)`,
            "gi",
        ),
        "[ip]",
    ],
    [new RegExp(`(?<![\\d.])${V4}(?::\\d{1,5})?(?!\\.?\\d)`, "g"), "[ip]"],
    // the host a failed look-up names, whatever it is called
    [/\b(ENOTFOUND|EAI_AGAIN)\s+[^\s[\]]+/g, "$1 [host]"],
    // host names: with a top-level domain, or a name and a port (core-mosquitto:1883, localhost:8123), but not a file's
    // name in a path or a stack, with its line and column (/app/server.mjs:120:7)
    [new RegExp(`\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${TLDS})\\b(?::\\d{1,5})?`, "gi"), "[host]"],
    [/(?<![/\\])\b(?:localhost|[a-z][a-z0-9]*(?:[.-][a-z0-9]+)+):\d{2,5}\b(?!:\d)/gi, "[host]"],
    // ids and secrets as long runs: Home Assistant's 32-hex ids, longer hex, long runs of mixed-case letters and digits
    [/\b[0-9a-f]{32}\b/gi, "[id]"],
    [/\b[0-9a-f]{33,}\b/gi, "[token]"],
    [/(?<![\w+/=-])(?=[\w+/=-]*[A-Z])(?=[\w+/=-]*[a-z])(?=[\w+/=-]*\d)[\w+/=-]{32,}/g, "[token]"],
];

/**
 * What goes after the names: a Zigbee address inside an id (`light.0x…_left`, `c4_device_0x…`), which may be one of the
 * names and is then replaced whole.
 */
const INSIDE_IDS: [RegExp, string] = [/(?<![0-9a-z])0x[0-9a-f]{12}([0-9a-f]{4})(?![0-9a-f])/gi, "0x…$1"];

/**
 * The pattern that finds a table's names, made once for each table. Studio's own words are in it too, and are left as
 * they are: at any place the longest wins, so "Home Assistant" stays when an area is called Home, and an entity called
 * "Keypad Control4 events" is still found whole.
 */
const finders = new WeakMap<NameTable, {find: RegExp; label: Map<string, string | null>} | null>();
function finderOf(table: NameTable) {
    if (!finders.has(table)) {
        const all: [string, string | null][] = [...table, ...OWN_WORDS.map((w): [string, null] => [w, null])].sort((a, b) => b[0].length - a[0].length);
        const find = new RegExp(whole(all.map(([n]) => escaped(n).replace(/ /g, "\\s+")).join("|")), "giu");
        finders.set(table, table.length ? {find, label: new Map(all.map(([n, l]) => [n.toLowerCase(), l]))} : null);
    }
    return finders.get(table);
}

/** `text` without private data: `table`'s names replaced (nameTable), and addresses and secrets removed. */
export function cleanText(text: string, table: NameTable = []): string {
    let out = text;
    for (const [rule, by] of RULES) out = out.replace(rule, by);
    const f = finderOf(table);
    if (f)
        out = out.replace(f.find, (m) => {
            const label = f.label.get(m.toLowerCase().replace(/\s+/g, " "));
            return label === null ? m : (label ?? "[name]");
        });
    return out.replace(...INSIDE_IDS);
}
