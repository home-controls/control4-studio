/**
 * Where Home Assistant is: inside the add-on, Core through the Supervisor with SUPERVISOR_TOKEN; elsewhere HA_URL with
 * HA_TOKEN. The live store (live.ts) talks to it.
 */

/** Where Home Assistant is, and the token for it. */
export interface HaEndpoint {
    /** The REST base, without a trailing slash (`http://supervisor/core/api`). */
    rest: string;
    /** The WebSocket URL (`ws://supervisor/core/websocket`). */
    ws: string;
    token: string;
}

/** The endpoint from the environment: the Supervisor's inside the add-on, else HA_URL + HA_TOKEN; undefined if neither. */
export function endpointFromEnv(env: NodeJS.ProcessEnv): HaEndpoint | undefined {
    if (env.SUPERVISOR_TOKEN) return {rest: "http://supervisor/core/api", ws: "ws://supervisor/core/websocket", token: env.SUPERVISOR_TOKEN};
    if (env.HA_URL && env.HA_TOKEN) {
        const base = env.HA_URL.replace(/\/+$/, "");
        return {rest: `${base}/api`, ws: `${base.replace(/^http/, "ws")}/api/websocket`, token: env.HA_TOKEN};
    }
    return undefined;
}
