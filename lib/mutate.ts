import { getClientToday } from "@/lib/clientDate";
import { getQueue } from "@/lib/offline/queue";

export interface Op {
  method: "POST" | "PATCH" | "DELETE" | "PUT";
  url: string;
  body?: unknown;
  /** Client generated id so a replay is applied once. */
  id?: string;
}
export type MutateResult = { ok: true; queued: boolean } | { ok: false; error: string };

const send: typeof fetch = (input, init) => fetch(input, init);

/**
 * Every client write goes through here. The op is queued, then replayed at once.
 * If the network or the Access session is down it stays queued and the app says so.
 * The client's local date travels with the op so XP lands on the day the work was done.
 */
export async function mutate(op: Op): Promise<MutateResult> {
  const q = getQueue();
  const entry = await q.enqueue({
    id: op.id ?? crypto.randomUUID(),
    method: op.method,
    url: op.url,
    body: op.body,
    headers: { "X-Client-Date": getClientToday() },
  });
  const r = await q.replay(send);
  const o = r.outcomes[entry];
  if (o?.status === "sent") return { ok: true, queued: false };
  if (o?.status === "dropped") return { ok: false, error: o.error };
  return { ok: true, queued: true };
}
