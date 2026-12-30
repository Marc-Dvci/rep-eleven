import { DAY, type LoggedSet, type Session } from "../../src/core/log";

export const NOW = Date.parse("2026-12-30T12:00:00Z");
export const set = (reps: number, kg = 40, more: Partial<LoggedSet> = {}): LoggedSet => ({
  type: "normal",
  kg,
  reps,
  ...more,
});
/** A workout some days ago with one lift. */
export const day = (ago: number, sets: LoggedSet[], template = "ext", title = "Leg Extension (Machine)"): Session => ({
  id: `${template}${ago}`,
  title: "Legs",
  start: NOW - ago * DAY,
  lifts: [{ template, title, sets }],
});
export const times = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));
