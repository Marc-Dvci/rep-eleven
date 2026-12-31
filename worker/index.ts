import { open, seal, sign, verify } from "./crypto";

/** What the server needs. It keeps nothing else: a session lives in an encrypted cookie in the user's own browser. */
export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  HEVY_CLIENT_ID?: string;
  HEVY_CLIENT_SECRET?: string;
  /** 32 random bytes, base64. */
  SESSION_KEY?: string;
}

interface Tokens {
  access: string;
  refresh: string;
  /** When the access token ends, in milliseconds. */
  until: number;
  username: string;
}

const AUTHORIZE = "https://hevy.com/oauth/authorize";
const TOKEN = "https://hevy.com/api/token";
const API = "https://api.hevyapp.com/v1/";
const SESSION = "__Host-session";
const STATE = "__Host-state";
const MONTHS_3 = 90 * 24 * 3600;

/** The only Hevy calls the page may make, by method. */
const ALLOWED: Record<string, RegExp> = {
  GET: /^(workouts|workouts\/events|workouts\/count|exercise_templates|pinned_notes|user\/info)$/,
  POST: /^pinned_notes$/,
  PUT: /^pinned_notes\/[0-9a-f-]{36}$/,
  DELETE: /^pinned_notes\/[0-9a-f-]{36}$/,
};
const PARAMS = new Set(["page", "pageSize", "since"]);

const HEADERS: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000",
};

const json = (body: unknown, status = 200, headers: HeadersInit = {}): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

const cookie = (name: string, value: string, maxAge: number): string =>
  `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

const readCookie = (request: Request, name: string): string | undefined =>
  request.headers
    .get("Cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);

const redirect = (to: string, ...cookies: string[]): Response => {
  const headers = new Headers({ Location: to, "Cache-Control": "no-store" });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
};

type Ready = Env & Required<Pick<Env, "HEVY_CLIENT_ID" | "HEVY_CLIENT_SECRET" | "SESSION_KEY">>;
const ready = (env: Env): env is Ready => !!(env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET && env.SESSION_KEY);

async function login(request: Request, env: Ready): Promise<Response> {
  const state = crypto.randomUUID();
  const to = new URL(AUTHORIZE);
  to.searchParams.set("client_id", env.HEVY_CLIENT_ID);
  to.searchParams.set("redirect_uri", new URL("/auth/callback", request.url).href);
  to.searchParams.set("state", state);
  return redirect(to.href, cookie(STATE, await sign(state, env.SESSION_KEY), 600));
}

async function tokens(env: Ready, form: Record<string, string>, username = ""): Promise<Tokens | undefined> {
  const response = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...form, client_id: env.HEVY_CLIENT_ID, client_secret: env.HEVY_CLIENT_SECRET }),
  });
  if (!response.ok) return undefined;
  const t = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    username?: string;
  };
  if (!t.access_token || !t.refresh_token) return undefined;
  return {
    access: t.access_token,
    refresh: t.refresh_token,
    until: Date.now() + (t.expires_in ?? 3600) * 1000,
    username: t.username ?? username,
  };
}

const sessionCookie = async (t: Tokens, env: Ready): Promise<string> =>
  cookie(SESSION, await seal(JSON.stringify(t), env.SESSION_KEY), MONTHS_3);

async function callback(request: Request, env: Ready): Promise<Response> {
  const url = new URL(request.url);
  const forget = cookie(STATE, "", 0);
  if (url.searchParams.get("error")) return redirect("/?sign-in=declined", forget);
  const expected = await verify(readCookie(request, STATE) ?? "", env.SESSION_KEY);
  const code = url.searchParams.get("code");
  if (!code || !expected || expected !== url.searchParams.get("state")) return redirect("/?sign-in=failed", forget);
  const t = await tokens(env, { grant_type: "authorization_code", code });
  return t ? redirect("/?sign-in=done", forget, await sessionCookie(t, env)) : redirect("/?sign-in=failed", forget);
}

async function session(request: Request, env: Ready): Promise<Tokens | undefined> {
  const text = await open(readCookie(request, SESSION) ?? "", env.SESSION_KEY);
  return text ? (JSON.parse(text) as Tokens) : undefined;
}

/** A refresh token works once, so the page renews it in one place and one tab at a time. */
async function renew(current: Tokens, env: Ready): Promise<Response> {
  const t = await tokens(env, { grant_type: "refresh_token", refresh_token: current.refresh }, current.username);
  if (!t) return json({ connected: false }, 401, { "Set-Cookie": cookie(SESSION, "", 0) });
  return json({ connected: true, username: t.username, until: t.until }, 200, {
    "Set-Cookie": await sessionCookie(t, env),
  });
}

async function relay(request: Request, path: string, t: Tokens): Promise<Response> {
  if (!ALLOWED[request.method]?.test(path)) return json({ error: "Not available" }, 404);
  if (t.until <= Date.now()) return json({ error: "Expired" }, 401);
  const to = new URL(path, API);
  for (const [k, v] of new URL(request.url).searchParams) if (PARAMS.has(k)) to.searchParams.set(k, v);
  const headers: Record<string, string> = { Authorization: `Bearer ${t.access}`, Accept: "application/json" };
  const body = request.method === "POST" || request.method === "PUT" ? await request.text() : undefined;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const answer = await fetch(to, {
    method: request.method,
    headers,
    body,
  });
  return new Response(answer.body, {
    status: answer.status,
    headers: { "Content-Type": answer.headers.get("Content-Type") ?? "application/json", "Cache-Control": "no-store" },
  });
}

/** A change may only come from this page: a form or a script on another site can't send this header. */
const fromThisPage = (request: Request): boolean =>
  request.headers.get("Origin") === new URL(request.url).origin && request.headers.get("X-Rep-Eleven") === "1";

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/health") return json({ ok: true, signIn: ready(env) });
  if (!pathname.startsWith("/api/") && !pathname.startsWith("/auth/")) return env.ASSETS.fetch(request);
  if (!ready(env))
    return pathname === "/api/session" ? json({ connected: false, signIn: false }) : redirect("/?sign-in=off");
  const reads = request.method === "GET" || request.method === "HEAD";
  if (!reads && !fromThisPage(request)) return json({ error: "Refused" }, 403);

  if (pathname === "/auth/login") return login(request, env);
  if (pathname === "/auth/callback") return callback(request, env);
  if (pathname === "/auth/logout" && request.method === "POST")
    return json({ connected: false }, 200, { "Set-Cookie": cookie(SESSION, "", 0) });

  const t = await session(request, env);
  if (pathname === "/api/session")
    return json(
      t ? { connected: true, signIn: true, username: t.username, until: t.until } : { connected: false, signIn: true },
    );
  if (!t) return json({ error: "Not connected" }, 401);
  if (pathname === "/auth/renew" && request.method === "POST") return renew(t, env);
  if (pathname.startsWith("/api/hevy/")) return relay(request, pathname.slice("/api/hevy/".length), t);
  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const answer = await route(request, env);
    const out = new Response(answer.body, answer);
    for (const [k, v] of Object.entries(HEADERS)) out.headers.set(k, v);
    return out;
  },
};
