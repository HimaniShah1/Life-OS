const BLOCKED_HOST = /^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i;

function isPrivateHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "");
  if (BLOCKED_HOST.test(h)) return true;
  if (h === "::1" || h === "::" || /^f[cd][0-9a-f]{2}:/i.test(h) || /^fe80:/i.test(h)) return true;
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** Parses to an http(s) URL on a public host, or returns null. */
export function safeUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (isPrivateHost(u.hostname)) return null;
  return u;
}

interface Probe {
  result: "ok" | "unverified";
  /** A 404, 410 or unusable address: not worth keeping even as unverified. */
  dead: boolean;
}

async function probe(url: string, fetchFn: typeof fetch, timeoutMs: number): Promise<Probe> {
  const u = safeUrl(url);
  if (!u) return { result: "unverified", dead: true };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchFn(u.toString(), { method: "GET", redirect: "follow", signal: ctl.signal, headers: { "User-Agent": "life-os-link-check" } });
    void res.body?.cancel?.().catch(() => {});
    if (res.status >= 200 && res.status < 300) return { result: "ok", dead: false };
    return { result: "unverified", dead: res.status === 404 || res.status === 410 };
  } catch {
    // A timeout or network error says nothing about the link, so it is kept and marked.
    return { result: "unverified", dead: false };
  } finally {
    clearTimeout(timer);
  }
}

/** "ok" when the page answers with a success status, otherwise "unverified". Times out after 5 s. */
export async function checkLink(url: string, fetchFn: typeof fetch = fetch, timeoutMs = 5000): Promise<"ok" | "unverified"> {
  return (await probe(url, fetchFn, timeoutMs)).result;
}

/**
 * What to do with a link a model suggested: keep it verified, keep it marked unverified
 * (timeout, bot block, server error), or drop it (404, 410, not http, private host).
 */
export async function vetLink(url: string, fetchFn: typeof fetch = fetch, timeoutMs = 5000): Promise<{ url: string; status: "verified" | "unverified" } | null> {
  const u = safeUrl(url);
  if (!u) return null;
  const p = await probe(url, fetchFn, timeoutMs);
  if (p.dead) return null;
  return { url: u.toString(), status: p.result === "ok" ? "verified" : "unverified" };
}
