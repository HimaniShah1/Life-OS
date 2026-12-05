// A write queue for a single user. Ops are stored (IndexedDB in the browser), sent in order,
// and removed only after the server confirms. Single user, so last write wins.

export interface QueuedOp {
  id: string;
  seq: number;
  method: "POST" | "PATCH" | "PUT" | "DELETE";
  url: string;
  body?: unknown;
  headers: Record<string, string>;
  /** Bumped when a later write is merged in, so an in-flight send never deletes a newer body. */
  rev: number;
}

export interface QueueStore {
  all(): Promise<QueuedOp[]>;
  put(op: QueuedOp): Promise<void>;
  remove(id: string): Promise<void>;
}

export type Outcome = { status: "sent" } | { status: "dropped"; error: string } | { status: "kept" };
export interface ReplayResult {
  sent: number;
  dropped: number;
  pending: number;
  needsSignIn: boolean;
  outcomes: Record<string, Outcome>;
}
export interface QueueState {
  pending: number;
  needsSignIn: boolean;
}

export type NewOp = Pick<QueuedOp, "id" | "method" | "url" | "body"> & { headers?: Record<string, string> };

export function memoryStore(): QueueStore {
  const m = new Map<string, QueuedOp>();
  return {
    all: async () => [...m.values()].map((o) => ({ ...o })).sort((a, b) => a.seq - b.seq),
    put: async (op) => void m.set(op.id, { ...op }),
    remove: async (id) => void m.delete(id),
  };
}

export function idbStore(name = "life-os-queue"): QueueStore {
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("ops", { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction("ops", mode);
      const req = fn(tx.objectStore("ops"));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    });
  };
  return {
    all: async () => ((await run("readonly", (s) => s.getAll())) as QueuedOp[]).sort((a, b) => a.seq - b.seq),
    put: async (op) => void (await run("readwrite", (s) => s.put(op))),
    remove: async (id) => void (await run("readwrite", (s) => s.delete(id))),
  };
}

const isRedirectLike = (r: Response) =>
  r.type === "opaqueredirect" || r.redirected || (r.status >= 300 && r.status < 400) || r.status === 401 || r.status === 403;

export function createQueue(store: QueueStore) {
  let needsSignIn = false;
  let lock: Promise<unknown> = Promise.resolve();
  let chain: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(s: QueueState) => void>();

  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = lock.then(fn, fn);
    lock = next.catch(() => undefined);
    return next;
  };
  const state = async (): Promise<QueueState> => ({ pending: (await store.all()).length, needsSignIn });
  const emit = async () => {
    const s = await state();
    listeners.forEach((l) => l(s));
  };

  /** Adds an op and returns the id of the queue entry that now carries it (an earlier one if merged). */
  function enqueue(op: NewOp): Promise<string> {
    return serial(async () => {
      const all = await store.all();
      const key = `${op.method} ${op.url}`;
      // Last write wins: a repeat PATCH/PUT to the same URL replaces or merges into the waiting one.
      if (op.method === "PATCH" || op.method === "PUT") {
        const same = all.find((o) => o.method === op.method && o.url === op.url);
        if (same) {
          const body =
            op.method === "PATCH" && isObj(same.body) && isObj(op.body) ? { ...same.body, ...op.body } : (op.body ?? same.body);
          await store.put({ ...same, body, headers: { ...same.headers, ...op.headers }, rev: same.rev + 1 });
          await emit();
          return same.id;
        }
      }
      void key;
      const seq = all.reduce((m, o) => Math.max(m, o.seq), 0) + 1;
      await store.put({ id: op.id, seq, method: op.method, url: op.url, body: op.body, headers: op.headers ?? {}, rev: 0 });
      await emit();
      return op.id;
    });
  }

  async function pass(fetchFn: typeof fetch): Promise<ReplayResult> {
    const result: ReplayResult = { sent: 0, dropped: 0, pending: 0, needsSignIn: false, outcomes: {} };
    for (const op of await store.all()) {
      const headers: Record<string, string> = { ...op.headers, "X-Op-Id": op.id };
      if (op.body !== undefined) headers["Content-Type"] = "application/json";
      let res: Response;
      try {
        res = await fetchFn(op.url, {
          method: op.method,
          headers,
          body: op.body === undefined ? undefined : JSON.stringify(op.body),
          redirect: "manual",
          credentials: "same-origin",
        });
      } catch {
        result.outcomes[op.id] = { status: "kept" };
        break; // offline: keep this and everything after it, in order
      }
      if (isRedirectLike(res)) {
        needsSignIn = true;
        result.needsSignIn = true;
        result.outcomes[op.id] = { status: "kept" };
        break;
      }
      needsSignIn = false;
      const goneOk = op.method === "DELETE" && res.status === 404;
      if (res.ok || goneOk) {
        const now = (await store.all()).find((o) => o.id === op.id);
        if (now && now.rev !== op.rev) continue; // a newer write merged in mid-flight, send again next pass
        await store.remove(op.id);
        result.sent += 1;
        result.outcomes[op.id] = { status: "sent" };
      } else if (res.status >= 500 || res.status === 408 || res.status === 429) {
        result.outcomes[op.id] = { status: "kept" };
        break;
      } else {
        const b = (await res.json().catch(() => null)) as { error?: string } | null;
        await store.remove(op.id); // the server will never accept it, so it must not block the rest
        result.dropped += 1;
        result.outcomes[op.id] = { status: "dropped", error: b?.error ?? "That change was rejected." };
      }
    }
    result.pending = (await store.all()).length;
    await emit();
    return result;
  }

  /** Passes run one after another, so an op is never sent by two replays at once. */
  function replay(fetchFn: typeof fetch): Promise<ReplayResult> {
    const next = chain.then(() => pass(fetchFn));
    chain = next.catch(() => undefined);
    return next;
  }

  return {
    enqueue,
    replay,
    state,
    /** The writes still waiting, oldest first. Screens use this to show work that has not reached the server yet. */
    pending: () => store.all(),
    subscribe(fn: (s: QueueState) => void) {
      listeners.add(fn);
      void state().then(fn);
      return () => void listeners.delete(fn);
    },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export type Queue = ReturnType<typeof createQueue>;

let shared: Queue | null = null;
/** Browser singleton. Falls back to memory when IndexedDB is blocked, so writes still work this session. */
export function getQueue(): Queue {
  if (!shared) {
    let store: QueueStore;
    try {
      store = typeof indexedDB === "undefined" ? memoryStore() : idbStore();
    } catch {
      store = memoryStore();
    }
    shared = createQueue(store);
  }
  return shared;
}

/** What the server refused during a replay, each message once, so the screen can say it instead of losing it. */
export function droppedErrors(r: ReplayResult): string[] {
  return [...new Set(Object.values(r.outcomes).flatMap((o) => (o.status === "dropped" ? [o.error] : [])))];
}
