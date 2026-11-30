// A blueprint's earlier copies: what each install of Studio's copy, and each copy put back, replaced in Home Assistant
// (the last 10 of each blueprint). A blueprint's banner lists them while Home Assistant's copy differs from Studio's;
// once it doesn't the banner is gone, so the foot of the device list has all three blueprints' too, closed until asked
// for. Each has Put back, which asks first, as an install does.
import type {JSX} from "preact";
import {useState} from "preact/hooks";
import {type BlueprintCopy, blueprintCopies, putBackBlueprint, STUDIO_BLUEPRINTS, type StudioBlueprint} from "./api";
import {confirmIt} from "./kit/dialog";
import {toast} from "./kit/toast";
import {Chip} from "./kit/ui";

const when = (at: string) => new Date(at).toLocaleString();

/** The first few input names, then how many more. */
const some = (keys: string[]) => (keys.length > 4 ? `${keys.slice(0, 4).join(", ")} and ${keys.length - 4} more` : keys.join(", "));

/** What tells a copy from the others: how it differs from Studio's. `all` names every input. */
function differs(c: BlueprintCopy, all = false): string {
    if (c.studios) return "Studio's copy";
    const names = all ? (keys: string[]) => keys.join(", ") : some;
    const parts = [
        c.onlyCopy.length ? `has ${names(c.onlyCopy)}` : "",
        c.onlyStudio.length ? `lacks ${names(c.onlyStudio)}` : "",
        c.changedDefaults.length ? `other defaults for ${names(c.changedDefaults)}` : "",
    ].filter(Boolean);
    return parts.length ? `Against Studio's: ${parts.join("; ")}` : "The same inputs as Studio's; the rules differ";
}

/** One blueprint's earlier copies, newest first: when each was replaced, how it differs from Studio's, and Put back. */
export function CopyList({name}: {name: StudioBlueprint}) {
    const [busy, setBusy] = useState(false);
    const copies = blueprintCopies.value[name];
    if (!copies?.backups.length) return null;
    const putBack = async (c: BlueprintCopy) => {
        const ok = await confirmIt({
            title: `Put back the ${name} blueprint replaced ${when(c.at)}?`,
            body: `This replaces blueprints/automation/${copies.path} in Home Assistant with the copy it had until ${when(c.at)}, and reloads automations. Every ${name} automation then runs on it. The copy it replaces is kept, and can be put back the same way.`,
            confirm: "Put back",
            danger: true,
        });
        if (!ok) return;
        setBusy(true);
        const err = await putBackBlueprint(name, c.at);
        setBusy(false);
        toast(err ?? `${name} put back; automations reloaded`, err ? "error" : "ok");
    };
    return (
        <ul class="plain small copy-list" data-blueprint={name}>
            {copies.backups.map((c) => (
                <li key={c.at}>
                    <span>Replaced {when(c.at)}</span>
                    <span class="copy-what" title={differs(c, true)}>
                        {differs(c)}
                    </span>
                    {c.current ? (
                        <Chip tone="muted" title="Home Assistant has this copy now">
                            In Home Assistant now
                        </Chip>
                    ) : (
                        <button type="button" class="btn small" onClick={() => putBack(c)} disabled={busy}>
                            Put back
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}

/**
 * For a blueprint's banner: a link that opens the blueprint's earlier copies, and the list while it is open. Neither is
 * there while Studio has no earlier copy of it.
 */
export function useEarlierCopies(name: StudioBlueprint): {link: JSX.Element | null; list: JSX.Element | null} {
    const [open, setOpen] = useState(false);
    const count = blueprintCopies.value[name]?.backups.length ?? 0;
    if (!count) return {link: null, list: null};
    return {
        link: (
            <button type="button" class="link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
                {open ? "Hide earlier copies" : `Earlier copies (${count})`}
            </button>
        ),
        list: open ? <CopyList name={name} /> : null,
    };
}

/** At the foot of the device list: every blueprint's earlier copies, closed until asked for. Not there while Studio has none. */
export function EarlierCopies() {
    const kept = STUDIO_BLUEPRINTS.filter((b) => blueprintCopies.value[b]?.backups.length);
    if (!kept.length) return null;
    const count = kept.reduce((n, b) => n + (blueprintCopies.value[b]?.backups.length ?? 0), 0);
    return (
        <details class="card setting-group earlier-copies">
            <summary class="t-subhead">
                <span>Earlier blueprint copies</span>
                <Chip tone="muted">{count}</Chip>
            </summary>
            <p class="small muted">
                What each install of Studio's copy, and each copy put back, replaced in Home Assistant: the last 10 of each blueprint. Putting one back replaces
                the blueprint Home Assistant has now, and keeps that one too.
            </p>
            {kept.map((b) => (
                <section key={b}>
                    <h3 class="t-label">{b}</h3>
                    <CopyList name={b} />
                </section>
            ))}
        </details>
    );
}
