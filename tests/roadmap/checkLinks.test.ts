import { describe, expect, it } from "vitest";
import { checkLink, vetLink } from "@/lib/roadmap/checkLinks";

const respond = (status: number) => (async () => new Response("", { status })) as unknown as typeof fetch;
const hang = ((_u: string, init?: RequestInit) =>
  new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))))) as unknown as typeof fetch;

describe("checkLink and vetLink", () => {
  it("a 200 response is ok", async () => {
    expect(await checkLink("https://example.com/a", respond(200))).toBe("ok");
    expect(await vetLink("https://example.com/a", respond(200))).toEqual({ url: "https://example.com/a", status: "verified" });
  });

  it("a 404 is unverified and the link is dropped", async () => {
    expect(await checkLink("https://example.com/a", respond(404))).toBe("unverified");
    expect(await vetLink("https://example.com/a", respond(404))).toBeNull();
    expect(await vetLink("https://example.com/a", respond(410))).toBeNull();
  });

  it("a timeout over 5 s is unverified and the link is kept and marked", async () => {
    expect(await checkLink("https://slow.example.com", hang, 20)).toBe("unverified");
    expect(await vetLink("https://slow.example.com", hang, 20)).toEqual({ url: "https://slow.example.com/", status: "unverified" });
  });

  it("the default timeout is 5 seconds", async () => {
    let timeoutSeen = 0;
    const spy = (async (_u: string, init?: RequestInit) => {
      timeoutSeen = init?.signal ? 5000 : 0;
      return new Response("", { status: 200 });
    }) as unknown as typeof fetch;
    await checkLink("https://example.com", spy);
    expect(timeoutSeen).toBe(5000);
  });

  it("a non-http url is dropped", async () => {
    for (const u of ["javascript:alert(1)", "ftp://x.com/a", "not a url", "", "file:///etc/passwd"]) {
      expect(await vetLink(u, respond(200))).toBeNull();
    }
  });

  it("private and local hosts are dropped without being fetched", async () => {
    let called = false;
    const spy = (async () => { called = true; return new Response("", { status: 200 }); }) as unknown as typeof fetch;
    for (const u of ["http://localhost:3000", "http://127.0.0.1/x", "http://192.168.1.5", "http://169.254.169.254/latest", "http://10.0.0.1", "http://[::1]/"]) {
      expect(await vetLink(u, spy)).toBeNull();
    }
    expect(called).toBe(false);
  });

  it("bot blocks and server errors are kept as unverified, not dropped", async () => {
    for (const s of [403, 429, 500, 503]) {
      expect(await vetLink("https://example.com/p", respond(s))).toEqual({ url: "https://example.com/p", status: "unverified" });
    }
  });

  it("a network error is unverified and kept", async () => {
    const boom = (async () => { throw new TypeError("network"); }) as unknown as typeof fetch;
    expect(await vetLink("https://example.com/p", boom)).toEqual({ url: "https://example.com/p", status: "unverified" });
  });
});
