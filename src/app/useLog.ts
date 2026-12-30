import { useCallback, useEffect, useState } from "react";
import { toSession, type Session } from "../core/log";
import type { PinnedNote } from "../core/open";
import { EXAMPLE_EQUIPMENT, exampleLog, exampleNotes } from "../example/log";
import * as hevy from "../hevy/client";
import { forget, keepLog, lastUser, readLog } from "./keep";
import type { Unit } from "./words";

export interface Log {
  mine: boolean;
  signIn: boolean;
  /** Someone used this device before, and the page is finding out whether they are still connected. */
  waiting?: boolean;
  username?: string;
  sessions: Session[];
  notes: PinnedNote[];
  equipment: Record<string, string>;
  unit: Unit;
  /** Share of the history read so far, while it is being read. */
  progress?: number;
  failed?: boolean;
}

interface Saved {
  version: 1;
  username: string;
  synced: number;
  unit: Unit;
  sessions: Session[];
  equipment: Record<string, string>;
}
/** Time between two drawings of a history that is still being read. */
const REDRAW = 700;

const example = (signIn: boolean): Log => ({
  mine: false,
  signIn,
  unit: "kg",
  sessions: exampleLog(Date.now()).map(toSession),
  notes: exampleNotes(Date.now()),
  equipment: EXAMPLE_EQUIPMENT,
});

export function useLog() {
  const [log, setLog] = useState<Log>(() => {
    const username = lastUser();
    return username
      ? { mine: true, signIn: true, waiting: true, username, unit: "kg", sessions: [], notes: [], equipment: {} }
      : example(false);
  });

  const load = useCallback(async () => {
    const account = await hevy.account();
    if (!account.connected || !account.username) {
      // The access ended in Hevy, so nothing read through it stays here.
      if (account.signIn && lastUser()) await forget();
      setLog(example(account.signIn));
      return;
    }
    const { username } = account;
    const saved = await readLog<Saved>();
    const usable = saved?.version === 1 && saved.username === username ? saved : undefined;
    const synced = Date.now();
    const byId = new Map((usable?.sessions ?? []).map((s) => [s.id, s]));
    const now = () => [...byId.values()].sort((a, b) => b.start - a.start);
    setLog({
      mine: true,
      signIn: true,
      username,
      notes: [],
      unit: usable?.unit ?? "kg",
      sessions: usable?.sessions ?? [],
      equipment: usable?.equipment ?? {},
      progress: usable ? undefined : 0,
    });
    try {
      const about = Promise.all([hevy.equipment(), hevy.weightUnit(), hevy.pinnedNotes()]);
      about.catch(() => undefined); // Reported below, once the workouts are in.
      if (usable) {
        const { updated, deleted } = await hevy.changes(usable.synced);
        for (const w of updated) byId.set(w.id, toSession(w));
        for (const id of deleted) byId.delete(id);
      } else {
        let drawn = 0;
        await hevy.workouts((list, done, of) => {
          for (const w of list) byId.set(w.id, toSession(w));
          const draw = Date.now() - drawn > REDRAW;
          if (draw) drawn = Date.now();
          setLog((l) => ({ ...l, progress: done / Math.max(1, of), ...(draw ? { sessions: now() } : {}) }));
        });
      }
      const [equipment, unit, notes] = await about;
      const sessions = now();
      await keepLog(username, { version: 1, username, synced, unit, sessions, equipment } satisfies Saved);
      setLog((l) => ({ ...l, unit, sessions, equipment, notes, progress: undefined }));
    } catch {
      setLog((l) => ({ ...l, sessions: now(), progress: undefined, failed: true }));
    }
  }, []);

  useEffect(() => void load(), [load]);

  const readNotes = useCallback(async () => {
    const notes = await hevy.pinnedNotes();
    setLog((l) => ({ ...l, notes }));
  }, []);
  const leave = async () => {
    try {
      await hevy.disconnect();
    } finally {
      await forget();
      setLog(example(true));
    }
  };
  return { log, leave, readNotes, retry: () => void load(), showExample: () => setLog(example(true)) };
}
