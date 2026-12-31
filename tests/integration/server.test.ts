import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { open, seal, sign, verify } from "../../worker/crypto";
import server, { type Env } from "../../worker/index";

const SITE = "https://rep-eleven.test";
const env: Env = {
  ASSETS: { fetch: () => Promise.resolve(new Response("<title>Rep Eleven</title>")) },
  HEVY_CLIENT_ID: "client",
  HEVY_CLIENT_SECRET: "secret",
  SESSION_KEY: btoa("0123456789abcdef0123456789abcdef"),
};
const hevy = vi.fn<(url: URL | string, init?: RequestInit) => Promise<Response>>();
const call = (path: string, init: RequestInit = {}, using: Env = env) =>
  server.fetch(new Request(SITE + path, init), using);
const cookies = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]!);
const session = async (over: object = {}) =>
  `__Host-session=${await seal(JSON.stringify({ access: "A", refresh: "R", until: Date.now() + 60_000, username: "ana", ...over }), env.SESSION_KEY!)}`;
const own = { Origin: SITE, "X-Rep-Eleven": "1" };

beforeEach(() => {
  hevy.mockReset();
  vi.stubGlobal("fetch", hevy);
});
afterEach(() => vi.unstubAllGlobals());

describe("signing in", () => {
  it("sends people to Hevy with a signed state, then keeps the tokens in one encrypted cookie", async () => {
    const start = await call("/auth/login");
    const to = new URL(start.headers.get("Location")!);
    expect(to.origin + to.pathname).toBe("https://hevy.com/oauth/authorize");
    expect(to.searchParams.get("redirect_uri")).toBe(`${SITE}/auth/callback`);

    hevy.mockResolvedValue(Response.json({ access_token: "A", refresh_token: "R", expires_in: 3600, username: "ana" }));
    const back = await call(`/auth/callback?code=c&state=${to.searchParams.get("state")}`, {
      headers: { Cookie: cookies(start)[0]! },
    });
    expect(back.headers.get("Location")).toBe("/?sign-in=done");
    expect(String(hevy.mock.calls[0]![1]!.body)).toBe(
      "grant_type=authorization_code&code=c&client_id=client&client_secret=secret",
    );
    const set = back.headers.getSetCookie().find((c) => c.startsWith("__Host-session="))!;
    expect(set).toMatch(/HttpOnly; Secure; SameSite=Lax/);
    expect(set).not.toContain("ana");
    const now = await call("/api/session", { headers: { Cookie: set.split(";")[0]! } });
    expect(await now.json()).toMatchObject({ connected: true, username: "ana" });
  });

  it("stops when the state is missing, changed, or from another browser", async () => {
    const start = await call("/auth/login");
    for (const [state, Cookie] of [
      ["other", cookies(start)[0]!],
      [new URL(start.headers.get("Location")!).searchParams.get("state")!, "none=1"],
    ] as const) {
      const r = await call(`/auth/callback?code=c&state=${state}`, { headers: { Cookie } });
      expect(r.headers.get("Location")).toBe("/?sign-in=failed");
    }
    expect(hevy).not.toHaveBeenCalled();
  });

  it("says so when the person declines or Hevy refuses the code", async () => {
    expect((await call("/auth/callback?error=access_denied")).headers.get("Location")).toBe("/?sign-in=declined");
    hevy.mockResolvedValue(new Response("", { status: 400 }));
    const state = "s";
    const r = await call(`/auth/callback?code=c&state=${state}`, {
      headers: { Cookie: `__Host-state=${await sign(state, env.SESSION_KEY!)}` },
    });
    expect(r.headers.get("Location")).toBe("/?sign-in=failed");
  });

  it("answers a link checker, which asks for the headers only", async () => {
    expect((await call("/auth/login", { method: "HEAD" })).status).toBe(302);
    expect((await call("/api/health", { method: "HEAD" })).status).toBe(200);
  });

  it("runs without keys: the page works and sign-in is off", async () => {
    const bare = { ASSETS: env.ASSETS };
    expect(await (await call("/api/health", {}, bare)).json()).toEqual({ ok: true, signIn: false });
    expect(await (await call("/api/session", {}, bare)).json()).toEqual({ connected: false, signIn: false });
    expect(await (await call("/", {}, bare)).text()).toContain("Rep Eleven");
    expect((await call("/auth/login", {}, bare)).headers.get("Location")).toBe("/?sign-in=off");
  });
});

describe("a session", () => {
  it("is refused when the cookie was changed", async () => {
    const good = await session();
    const r = await call("/api/hevy/workouts", { headers: { Cookie: good.slice(0, -4) + "AAAA" } });
    expect(r.status).toBe(401);
  });

  it("renews its tokens and stores the new pair, because Hevy accepts a refresh token once", async () => {
    hevy.mockResolvedValue(Response.json({ access_token: "A2", refresh_token: "R2", expires_in: 3600 }));
    const r = await call("/auth/renew", { method: "POST", headers: { ...own, Cookie: await session({ until: 0 }) } });
    const stored = JSON.parse((await open(cookies(r)[0]!.split("=")[1]!, env.SESSION_KEY!))!);
    expect(stored).toMatchObject({ access: "A2", refresh: "R2", username: "ana" });
  });

  it("ends when Hevy no longer accepts the refresh token, and when the person disconnects", async () => {
    hevy.mockResolvedValue(new Response("", { status: 400 }));
    const headers = { ...own, Cookie: await session() };
    const ended = await call("/auth/renew", { method: "POST", headers });
    expect(ended.status).toBe(401);
    expect(ended.headers.get("Set-Cookie")).toMatch(/__Host-session=; .*Max-Age=0/);
    const left = await call("/auth/logout", { method: "POST", headers });
    expect(left.headers.get("Set-Cookie")).toMatch(/Max-Age=0/);
  });
});

describe("the relay to Hevy", () => {
  it("passes a page of workouts through, with the token added on the server", async () => {
    hevy.mockResolvedValue(Response.json({ page: 2, workouts: [] }));
    const r = await call("/api/hevy/workouts?page=2&pageSize=10&api-key=x", { headers: { Cookie: await session() } });
    const [url, init] = hevy.mock.calls[0]!;
    expect(String(url)).toBe("https://api.hevyapp.com/v1/workouts?page=2&pageSize=10");
    expect(init!.headers).toMatchObject({ Authorization: "Bearer A" });
    expect(await r.json()).toEqual({ page: 2, workouts: [] });
  });

  const NOTE = "pinned_notes/b459cba5-cd6d-463c-abd6-54f8eafcadcb";
  it.each([
    ["GET", "body_measurements"],
    ["GET", "routines"],
    ["GET", "workouts/../user/info/x"],
    ["GET", "https://example.com/"],
    ["POST", "workouts"],
    ["PUT", "workouts/b459cba5-cd6d-463c-abd6-54f8eafcadcb"],
    ["DELETE", "pinned_notes"],
    ["DELETE", "pinned_notes/../workouts/1"],
  ])("refuses %s %s", async (method, path) => {
    const r = await call(`/api/hevy/${path}`, { method, headers: { ...own, Cookie: await session() } });
    expect(r.status).toBe(404);
    expect(hevy).not.toHaveBeenCalled();
  });

  it.each([
    ["POST", "pinned_notes", '{"pinned_note":{}}'],
    ["PUT", NOTE, '{"pinned_note":{}}'],
    ["DELETE", NOTE, undefined],
  ])("passes %s %s on, only when the request comes from its own page", async (method, path, body) => {
    const Cookie = await session();
    const at = `/api/hevy/${path}`;
    expect((await call(at, { method, body, headers: { Cookie } })).status).toBe(403);
    expect(
      (await call(at, { method, body, headers: { ...own, Origin: "https://elsewhere.test", Cookie } })).status,
    ).toBe(403);
    expect(hevy).not.toHaveBeenCalled();
    hevy.mockResolvedValue(Response.json({}));
    expect((await call(at, { method, body, headers: { ...own, Cookie } })).status).toBe(200);
    const [url, init] = hevy.mock.calls[0]!;
    expect(String(url)).toBe(`https://api.hevyapp.com/v1/${path}`);
    expect([init!.method, init!.body]).toEqual([method, body]);
  });

  it("asks for a renewal when the token has ended, and passes Hevy's own refusals on", async () => {
    expect((await call("/api/hevy/workouts", { headers: { Cookie: await session({ until: 1 }) } })).status).toBe(401);
    hevy.mockResolvedValue(new Response("", { status: 429 }));
    expect((await call("/api/hevy/workouts", { headers: { Cookie: await session() } })).status).toBe(429);
  });
});

describe("the seals", () => {
  it("open only with the right key and only unchanged", async () => {
    const other = btoa("ffffffffffffffffffffffffffffffff");
    const sealed = await seal("text", env.SESSION_KEY!);
    expect(await open(sealed, env.SESSION_KEY!)).toBe("text");
    for (const bad of [sealed + "A", sealed.split(".")[0]!, "", "not a seal.at all"])
      expect(await open(bad, env.SESSION_KEY!)).toBeUndefined();
    expect(await open(sealed, other)).toBeUndefined();
    const signed = await sign("text", env.SESSION_KEY!);
    expect(await verify(signed, env.SESSION_KEY!)).toBe("text");
    expect(await verify(signed.replace("text", "test"), env.SESSION_KEY!)).toBeUndefined();
    expect(await verify("text", env.SESSION_KEY!)).toBeUndefined();
  });

  it("adds protective headers to every answer", async () => {
    const r = await call("/");
    expect(r.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
