import type { HevyWorkout } from "../core/log";
import type { PinnedNote } from "../core/open";

export interface Account {
  connected: boolean;
  /** Whether this server can sign people in. */
  signIn: boolean;
  username?: string;
  /** When the access ends, in milliseconds. */
  until?: number;
}

export interface Template {
  id: string;
  title: string;
  equipment?: string;
}

export class HevyError extends Error {
  constructor(readonly status: number) {
    super(`Hevy answered ${status}`);
  }
}

const OWN = { "X-Rep-Eleven": "1" };
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function account(): Promise<Account> {
  try {
    const r = await fetch("/api/session");
    if (r.ok && r.headers.get("Content-Type")?.includes("json")) return (await r.json()) as Account;
  } catch {
    // Without a server the example log still works.
  }
  return { connected: false, signIn: false };
}

export const disconnect = () => fetch("/auth/logout", { method: "POST", headers: OWN });

/** Hevy accepts a refresh token once, so one tab renews while the others wait, then look again. */
async function renew(): Promise<boolean> {
  return navigator.locks.request("rep-eleven-renew", async () => {
    const now = await account();
    if (!now.connected) return false;
    if ((now.until ?? 0) > Date.now() + 60_000) return true;
    return (await fetch("/auth/renew", { method: "POST", headers: OWN })).ok;
  });
}

/** Hevy counts requests over five minutes, for all the people who come through one server, so the limit can last that long. */
const PATIENCE = 6 * 60_000;
let onSlow: (slow: boolean) => void = () => undefined;
/** Calls back when Hevy's limit holds up the reading, and when it goes on. */
export const whenSlow = (tell: (slow: boolean) => void): void => void (onSlow = tell);

/** A connection that drops, or an answer that is cut off on the way. */
const lost = () => undefined;

async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  let since = 0;
  for (let attempt = 0; ; attempt++) {
    // Only a reading may be asked again. A change could be made twice.
    const again = attempt < 4 && !init;
    const r = await fetch(`/api/hevy/${path}`, init).catch(lost);
    const body: unknown = r?.ok ? await r.json().catch(lost) : undefined;
    if (r?.ok && (init || body !== undefined)) {
      if (since) onSlow(false);
      return body as T;
    }
    if (r?.status === 401 && attempt === 0 && (await renew())) continue;
    if (r?.status === 429 && !init && Date.now() - (since ||= Date.now()) < PATIENCE) {
      onSlow(true);
      await wait(Math.min(20_000, 1500 * 2 ** attempt));
      continue;
    }
    if (since) onSlow(false);
    if (!again || (r && !r.ok && r.status < 500)) throw new HevyError(r?.status ?? 0);
    await wait((!r || r.ok ? 300 : 1500) * 2 ** attempt);
  }
}

interface Page {
  page_count: number;
}

/** Every page of a list, newest first, a few at a time. `onPage` receives each page as soon as it is there. */
async function pages<T extends Page>(
  path: string,
  size: number,
  onPage: (page: T, done: number, of: number) => void,
): Promise<void> {
  const url = (n: number) => `${path}${path.includes("?") ? "&" : "?"}page=${n}&pageSize=${size}`;
  const first = await ask<T>(url(1));
  let done = 1;
  onPage(first, done, first.page_count);
  const rest = Array.from({ length: Math.max(0, first.page_count - 1) }, (_, i) => i + 2);
  const worker = async () => {
    for (let n = rest.shift(); n !== undefined; n = rest.shift())
      onPage(await ask<T>(url(n)), ++done, first.page_count);
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

export async function workouts(onPage: (list: HevyWorkout[], done: number, of: number) => void): Promise<void> {
  await pages<Page & { workouts?: HevyWorkout[] }>("workouts", 10, (p, done, of) => onPage(p.workouts ?? [], done, of));
}

export interface Changes {
  updated: HevyWorkout[];
  deleted: string[];
}

export async function changes(since: number): Promise<Changes> {
  type Event = { type: "updated"; workout: HevyWorkout } | { type: "deleted"; id: string };
  const all: Changes = { updated: [], deleted: [] };
  await pages<Page & { events?: Event[] }>(`workouts/events?since=${new Date(since).toISOString()}`, 10, (p) => {
    for (const e of p.events ?? []) {
      if (e.type === "updated") all.updated.push(e.workout);
      else all.deleted.push(e.id);
    }
  });
  return all;
}

/** Equipment of every exercise, by its ID: Hevy's own and the ones the person made. */
export async function equipment(): Promise<Record<string, string>> {
  const all: Record<string, string> = {};
  await pages<Page & { exercise_templates?: Template[] }>("exercise_templates", 100, (p) => {
    for (const t of p.exercise_templates ?? []) if (t.equipment) all[t.id] = t.equipment;
  });
  return all;
}

export const weightUnit = async (): Promise<"kg" | "lbs"> =>
  (await ask<{ data?: { weight_unit?: "kg" | "lbs" }; weight_unit?: "kg" | "lbs" }>("user/info").then(
    (u) => u.data?.weight_unit ?? u.weight_unit,
  )) ?? "kg";

export async function pinnedNotes(): Promise<PinnedNote[]> {
  const all: PinnedNote[] = [];
  await pages<Page & { pinned_notes?: PinnedNote[] }>("pinned_notes", 100, (p) => all.push(...(p.pinned_notes ?? [])));
  return all;
}

const write = (path: string, method: "POST" | "PUT" | "DELETE", note?: object) =>
  ask<unknown>(path, {
    method,
    headers: { ...OWN, "Content-Type": "application/json" },
    ...(note ? { body: JSON.stringify({ pinned_note: note }) } : {}),
  });
export const pin = (exercise_template_id: string, content: string) =>
  write("pinned_notes", "POST", { exercise_template_id, content });
export const rewrite = (id: string, content: string) => write(`pinned_notes/${id}`, "PUT", { content });
export const unpin = (id: string) => write(`pinned_notes/${id}`, "DELETE");
