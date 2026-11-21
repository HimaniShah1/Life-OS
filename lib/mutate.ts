import { getClientToday } from "@/lib/clientDate";

export interface Op {
  method: "POST" | "PATCH" | "DELETE" | "PUT";
  url: string;
  body?: unknown;
  /** Client generated id so a replay is applied once. */
  id?: string;
}
export type MutateResult = { ok: true; queued: boolean } | { ok: false; error: string };

/** Every client write goes through here. Task 9 swaps the body for the offline queue. */
export async function mutate(op: Op): Promise<MutateResult> {
  try {
    const res = await fetch(op.url, {
      method: op.method,
      headers: { "X-Client-Date": getClientToday(), ...(op.body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: op.body === undefined ? undefined : JSON.stringify(op.body),
    });
    if (res.ok) return { ok: true, queued: false };
    const b = (await res.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, error: b?.error ?? "That did not save." };
  } catch {
    return { ok: false, error: "You look offline. That did not save." };
  }
}
