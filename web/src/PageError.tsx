// What the page shows when a part of it throws while it draws: what happened in plain words, a Reload, a way back
// to the device list and Report a problem, instead of a blank panel. watchErrors says so in a toast when something
// fails outside drawing (a click, a request nobody waited for), where there is no panel to replace. Each error is kept
// for Report a problem too (report-problem.tsx).
import {Component, type ComponentChildren} from "preact";
import {Icon} from "./kit/icons";
import {toast} from "./kit/toast";
import {noteError, openReport} from "./report-problem";

/** An error as one line: its name and what it said, or whatever was thrown. */
export function errorText(e: unknown): string {
    if (e instanceof Error) return e.message ? `${e.name}: ${e.message}` : e.name;
    return String(e ?? "Unknown error");
}

interface Props {
    /** Offers the way back to the device list (not on the list itself, where it leads nowhere). */
    back?: boolean;
    /**
     * Where the browser keeps this page's unsaved changes (a device's or a remote's). They come back on a reload, so
     * the page offers a reload without them too, in case they are what it can't draw.
     */
    draft?: string;
    children: ComponentChildren;
}

/** Whether the browser holds unsaved changes under `key`. */
function hasDraft(key: string | undefined): boolean {
    try {
        return !!key && localStorage.getItem(key) !== null;
    } catch {
        return false;
    }
}

/**
 * Draws its children, or what went wrong when one of them throws while drawing. Around a routed page it starts again
 * with the next page (App.tsx keys the page it is in).
 */
export class PageError extends Component<Props, {failed: boolean; error?: unknown}> {
    state: {failed: boolean; error?: unknown} = {failed: false};

    static getDerivedStateFromError(error: unknown) {
        return {failed: true, error};
    }

    componentDidCatch(error: unknown) {
        console.error("Control4 Studio: a page failed to draw", error);
        noteError(error);
    }

    render() {
        if (!this.state.failed) return this.props.children;
        const {draft} = this.props;
        const kept = hasDraft(draft);
        const withoutDraft = () => {
            try {
                if (draft) localStorage.removeItem(draft);
            } catch {
                /* nothing to remove */
            }
            location.reload();
        };
        return (
            <div class="page page-error" role="alert">
                <div class="page-head">
                    <div>
                        {this.props.back && (
                            <a class="back t-small" href="#/devices">
                                <Icon name="back" size={16} /> Devices
                            </a>
                        )}
                        <h1>This page couldn't be shown</h1>
                        <p class="lede">
                            Control4 Studio ran into an error while drawing it.{" "}
                            {kept
                                ? "Your unsaved changes on this page are kept in this browser and come back when it reloads."
                                : "Nothing was saved or changed in Home Assistant by this."}
                        </p>
                    </div>
                </div>
                <section class="card">
                    <div class="card-head">
                        <h2>What went wrong</h2>
                    </div>
                    <pre>{errorText(this.state.error)}</pre>
                    <p class="muted">
                        Reload reads everything again.
                        {kept && " If the page still can't be shown, reload it without your unsaved changes: they may be what it can't draw."} If it keeps
                        happening, please report it: Report a problem shows what it would send, with the line above, before anything goes.
                    </p>
                    <div class="row-btns">
                        <button type="button" class="btn primary" onClick={() => location.reload()}>
                            <Icon name="refresh" size={16} /> Reload
                        </button>
                        {kept && (
                            <button type="button" class="btn" onClick={withoutDraft}>
                                Reload without my unsaved changes
                            </button>
                        )}
                        {this.props.back && (
                            <a class="btn" href="#/devices">
                                Back to the device list
                            </a>
                        )}
                        <button type="button" class="btn" onClick={() => openReport(`The page couldn't be shown: ${errorText(this.state.error)}`)}>
                            <Icon name="alert" size={16} /> Report a problem
                        </button>
                    </div>
                </section>
            </div>
        );
    }
}

/** Errors the browser reports that mean nothing went wrong. */
const HARMLESS = /^ResizeObserver loop/;

/**
 * Tells the user when something failed that nothing caught: an error in a click's handler, or a request that failed
 * with nobody waiting for it. One toast for a burst of them; the browser's console has each one.
 */
export function watchErrors(): void {
    let last = 0;
    const say = (e: unknown) => {
        const text = errorText(e);
        if (Date.now() - last < 5000) return;
        last = Date.now();
        toast(`Something went wrong: ${text}. Reload the page if it keeps happening.`, "error", 8000);
    };
    const seen = (e: unknown) => {
        if (HARMLESS.test(errorText(e))) return;
        noteError(e);
        say(e);
    };
    window.addEventListener("error", (e) => seen(e.error ?? e.message));
    window.addEventListener("unhandledrejection", (e) => seen(e.reason));
}
