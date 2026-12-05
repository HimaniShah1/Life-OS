import { describe, expect, it } from "vitest";
import { createQueue, droppedErrors, memoryStore, type QueuedOp } from "@/lib/offline/queue";

type Call = { url: string; method: string; opId: string; body?: string };
const ok = () => new Response("{}", { status: 200 });

function setup(handler: (c: Call, n: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const q = createQueue(memoryStore());
  const fetchFn = (async (url: string, init: RequestInit) => {
    const c = { url, method: init.method!, opId: (init.headers as Record<string, string>)["X-Op-Id"], body: init.body as string | undefined };
    calls.push(c);
    return handler(c, calls.length);
  }) as unknown as typeof fetch;
  return { q, calls, fetchFn };
}

const post = (id: string, title = id) => ({ id, method: "POST" as const, url: "/api/goals", body: { title, clientOpId: id } });

describe("offline queue", () => {
  it("ops replay in the order they were queued", async () => {
    const { q, calls, fetchFn } = setup(ok);
    await q.enqueue(post("a"));
    await q.enqueue(post("b"));
    await q.enqueue({ id: "c", method: "DELETE", url: "/api/goals/9" });
    const r = await q.replay(fetchFn);
    expect(calls.map((c) => c.opId)).toEqual(["a", "b", "c"]);
    expect(r).toMatchObject({ sent: 3, pending: 0, needsSignIn: false });
  });

  it("the same op id replayed twice is applied once", async () => {
    const applied = new Set<string>();
    let lose = true;
    const { q, calls, fetchFn } = setup((c) => {
      applied.add(c.opId); // the server dedupes on client_op_id
      if (lose) { lose = false; throw new TypeError("connection dropped after the server saved it"); }
      return ok();
    });
    await q.enqueue(post("op-1"));
    expect((await q.replay(fetchFn)).pending).toBe(1);
    expect((await q.replay(fetchFn)).pending).toBe(0);
    expect(calls.map((c) => c.opId)).toEqual(["op-1", "op-1"]); // same id both times
    expect(applied.size).toBe(1);
    await q.replay(fetchFn);
    expect(calls).toHaveLength(2); // once sent, never sent again
  });

  it("a redirect response stops replay, keeps the op queued and sets needsSignIn", async () => {
    const { q, calls, fetchFn } = setup(() => ({ type: "opaqueredirect", status: 0, ok: false, redirected: false }) as unknown as Response);
    await q.enqueue(post("a"));
    await q.enqueue(post("b"));
    const r = await q.replay(fetchFn);
    expect(r).toMatchObject({ sent: 0, pending: 2, needsSignIn: true });
    expect(calls).toHaveLength(1); // stopped at the first
    expect((await q.state()).pending).toBe(2);
  });

  it("a 401 or 403 also counts as needing sign in", async () => {
    const { q, fetchFn } = setup(() => new Response("", { status: 403 }));
    await q.enqueue(post("a"));
    expect((await q.replay(fetchFn)).needsSignIn).toBe(true);
  });

  it("a network error keeps the op queued, in order", async () => {
    let down = true;
    const { q, calls, fetchFn } = setup(() => { if (down) throw new TypeError("offline"); return ok(); });
    await q.enqueue(post("a"));
    await q.enqueue(post("b"));
    expect(await q.replay(fetchFn)).toMatchObject({ sent: 0, pending: 2, needsSignIn: false });
    down = false;
    await q.replay(fetchFn);
    expect(calls.map((c) => c.opId)).toEqual(["a", "a", "b"]);
  });

  it("a double tap on one checkbox enqueues one op", async () => {
    const { q, calls, fetchFn } = setup(ok);
    await q.enqueue({ id: "t1", method: "PATCH", url: "/api/goals/4", body: { current: 1 } });
    await q.enqueue({ id: "t2", method: "PATCH", url: "/api/goals/4", body: { current: 0 } });
    expect((await q.state()).pending).toBe(1);
    await q.replay(fetchFn);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0].body!)).toEqual({ current: 0 });
  });

  it("patches to one goal merge, so no field is lost", async () => {
    const { q, calls, fetchFn } = setup(ok);
    await q.enqueue({ id: "a", method: "PATCH", url: "/api/goals/4", body: { actualHours: 0.5 } });
    await q.enqueue({ id: "b", method: "PATCH", url: "/api/goals/4", body: { current: 1 } });
    await q.replay(fetchFn);
    expect(JSON.parse(calls[0].body!)).toEqual({ actualHours: 0.5, current: 1 });
  });

  it("a rejected op (400) is dropped with its message so it cannot block the rest", async () => {
    const { q, calls, fetchFn } = setup((c) => (c.opId === "bad" ? Response.json({ error: "target must be more than 0" }, { status: 400 }) : ok()));
    await q.enqueue(post("bad"));
    await q.enqueue(post("good"));
    const r = await q.replay(fetchFn);
    expect(r).toMatchObject({ sent: 1, dropped: 1, pending: 0 });
    expect(r.outcomes.bad).toEqual({ status: "dropped", error: "target must be more than 0" });
    expect(calls.map((c) => c.opId)).toEqual(["bad", "good"]);
  });

  it("a server error keeps the op for a later retry; deleting something already gone counts as sent", async () => {
    let n = 0;
    const { q, fetchFn } = setup(() => new Response("", { status: n++ === 0 ? 503 : 404 }));
    await q.enqueue({ id: "d", method: "DELETE", url: "/api/goals/3" });
    expect((await q.replay(fetchFn)).pending).toBe(1);
    expect(await q.replay(fetchFn)).toMatchObject({ sent: 1, pending: 0 });
  });

  it("concurrent replays never send an op twice", async () => {
    const { q, calls, fetchFn } = setup(async () => { await new Promise((r) => setTimeout(r, 5)); return ok(); });
    await q.enqueue(post("a"));
    await Promise.all([q.replay(fetchFn), q.replay(fetchFn), q.replay(fetchFn)]);
    expect(calls).toHaveLength(1);
  });

  it("stored ops keep the client date they were made on", async () => {
    const store = memoryStore();
    const q = createQueue(store);
    await q.enqueue({ ...post("a"), headers: { "X-Client-Date": "2026-11-20" } });
    const [op] = (await store.all()) as QueuedOp[];
    expect(op.headers["X-Client-Date"]).toBe("2026-11-20");
  });
});

describe("promises refused on replay", () => {
  it("a promise queued offline and refused because the week filled up is dropped with the refusal copy", async () => {
    const msg = "You've earned 1 this week. Finish them to unlock more.";
    const { q, fetchFn } = setup(() => Response.json({ error: msg }, { status: 400 }));
    const id = await q.enqueue({ id: "p1", method: "POST", url: "/api/commitments", body: { goalId: 4 } });
    const r = await q.replay(fetchFn);
    expect(r.outcomes[id]).toEqual({ status: "dropped", error: msg });
    expect(r.pending).toBe(0);
  });
});

describe("droppedErrors", () => {
  it("lists what the server refused on replay, once each, so the screen can say it", async () => {
    const msg = "You've earned 1 this week. Finish them to unlock more.";
    const { q, fetchFn } = setup((c) => (c.opId === "ok" ? ok() : Response.json({ error: msg }, { status: 400 })));
    await q.enqueue({ id: "ok", method: "POST", url: "/api/goals", body: {} });
    await q.enqueue({ id: "p1", method: "POST", url: "/api/commitments", body: { goalId: 4 } });
    await q.enqueue({ id: "p2", method: "POST", url: "/api/commitments", body: { goalId: 5 } });
    expect(droppedErrors(await q.replay(fetchFn))).toEqual([msg]);
  });
});
