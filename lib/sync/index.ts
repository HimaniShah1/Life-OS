import { getQueue, type ReplayResult } from "@/lib/offline/queue";

const send: typeof fetch = (input, init) => fetch(input, init);

/**
 * Sends every waiting change to the Worker, in order. Safe to call from anywhere, any number of times:
 * replays are serial, an acknowledged change is removed once, and the server treats every write as repeatable
 * (creates carry a client operation id, status changes set a state rather than flip one).
 */
export const syncPendingChanges = (fetchFn: typeof fetch = send): Promise<ReplayResult> => getQueue().replay(fetchFn);
