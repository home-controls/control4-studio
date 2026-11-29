/**
 * The visual editor's list of c4_device's inputs, read from the blueprint itself: each input's key, the section it is
 * in, its name, description, default and selector. The blueprint is generated (tools/gen-c4-device.mjs), so reading
 * the committed file keeps one source for what the editor may write.
 */

import {parseDocument} from "yaml";

/** What kind of control an input's selector asks for: its single key (`select`, `number`, `entity`, ...). */
export type SelectorKind = string;

/** One blueprint input. */
export interface CatalogueInput {
    key: string;
    /** The section key it is declared in (`b1_section`, `night_section`, ...). */
    section: string;
    name: string;
    description: string;
    /** Its default, or undefined when it has none (then HA asks for it). */
    default: unknown;
    selectorKind: SelectorKind;
    /** The selector's settings (options, min / max, multiple, domain filter, ...). */
    selector: Record<string, unknown>;
}

/** One blueprint input section. */
export interface CatalogueSection {
    key: string;
    name: string;
    inputs: string[];
}

/** Every input of the blueprint, in the order HA's form shows them. */
export interface Catalogue {
    inputs: ReadonlyMap<string, CatalogueInput>;
    sections: readonly CatalogueSection[];
}

/** HA's `!input` tag, kept as a placeholder: the editor reads only the blueprint's input declarations. */
export const INPUT_TAG = {tag: "!input", resolve: (value: string) => ({__input: value}), identify: () => false};

interface Declaration {
    name?: string;
    description?: string;
    default?: unknown;
    selector?: Record<string, Record<string, unknown> | null>;
    input?: Record<string, Declaration>;
}

/** The catalogue of a blueprint, from its YAML text. Throws when the text is not a blueprint with inputs. */
export function readCatalogue(blueprintYaml: string): Catalogue {
    const doc = parseDocument(blueprintYaml, {customTags: [INPUT_TAG as never], uniqueKeys: true});
    if (doc.errors.length) throw new Error(`blueprint: ${doc.errors.map((e) => e.message).join("; ")}`);
    const top = (doc.toJS() as {blueprint?: {input?: Record<string, Declaration>}}).blueprint?.input;
    if (!top) throw new Error("blueprint: no inputs");
    const inputs = new Map<string, CatalogueInput>();
    const sections: CatalogueSection[] = [];
    const add = (key: string, d: Declaration, section: string) => {
        if (inputs.has(key)) throw new Error(`blueprint: input ${key} is declared twice`);
        const [selectorKind, selector] = Object.entries(d.selector ?? {})[0] ?? ["", {}];
        inputs.set(key, {
            key,
            section,
            name: d.name ?? key,
            description: d.description?.trim() ?? "",
            default: d.default,
            selectorKind,
            selector: selector ?? {},
        });
    };
    for (const [key, d] of Object.entries(top)) {
        if (d.input && !d.selector) {
            sections.push({key, name: d.name ?? key, inputs: Object.keys(d.input)});
            for (const [k, inner] of Object.entries(d.input)) add(k, inner, key);
        } else {
            sections.push({key: "", name: "", inputs: [key]});
            add(key, d, "");
        }
    }
    return {inputs, sections};
}
