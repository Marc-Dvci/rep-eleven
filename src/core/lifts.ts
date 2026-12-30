import { DAY, workingSets, type Session } from "./log";

/** Where the sets of a lift stop today, and for how long they have. */
export interface Stop {
  template: string;
  title: string;
  /** The number of reps the sets stop at. */
  reps: number;
  /** Workouts in a row, up to the latest, without one more rep than that. */
  held: number;
  /** Start of the first of them. */
  since: number;
  /** Weight at the start of the run and today, in kilograms. */
  from: number;
  to: number;
  /** The latest workout with this lift. */
  last: number;
  /** Working sets in the run. */
  sets: number;
}

/** A lift counts as current when it was done in the last eight weeks. */
const CURRENT_DAYS = 56;
const LATEST = 6;
const MIN_SESSIONS = 3;

const mostCommon = (list: number[]): number => {
  const n = new Map<number, number>();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
};

/** The current lifts of a log, the longest-held stop first. */
export function stops(sessions: Session[], now: number): Stop[] {
  const days = new Map<string, { title: string; start: number; kg: number; most: number; sets: number }[]>();
  for (const s of [...sessions].sort((a, b) => b.start - a.start)) {
    if (s.start > now) continue;
    for (const lift of s.lifts) {
      const work = workingSets(lift);
      if (work.length === 0) continue;
      const day = {
        title: lift.title,
        start: s.start,
        kg: Math.max(...work.map((w) => w.kg)),
        most: Math.max(...work.map((w) => w.reps)),
        sets: work.length,
      };
      days.set(lift.template, [...(days.get(lift.template) ?? []), day]);
    }
  }
  const out: Stop[] = [];
  for (const [template, all] of days) {
    const recent = all.filter((d) => d.start >= now - CURRENT_DAYS * DAY).slice(0, LATEST);
    const [latest] = all;
    if (!latest || recent.length < MIN_SESSIONS) continue;
    const reps = mostCommon(recent.map((d) => d.most));
    const past = all.findIndex((d) => d.most > reps);
    const run = past < 0 ? all : all.slice(0, past);
    const first = run.at(-1);
    out.push({
      template,
      title: latest.title,
      reps,
      held: run.length,
      since: first?.start ?? latest.start,
      from: first?.kg ?? latest.kg,
      to: latest.kg,
      last: latest.start,
      sets: run.reduce((n, d) => n + d.sets, 0),
    });
  }
  return out.sort((a, b) => b.held - a.held || b.sets - a.sets || a.title.localeCompare(b.title));
}

/** Equipment on which a last set can end alone: the weight can be put down at any point. */
const SAFE = new Set(["machine", "dumbbell"]);
/** Lifts whose form gives way before the muscle does, whatever the equipment. */
const NOT_ALONE = /deadlift|squat|good morning|clean|snatch|swing|thruster|lunge|step.?up/i;
export const canOpen = (title: string, equipment: string | undefined): boolean =>
  SAFE.has(equipment ?? "") && !NOT_ALONE.test(title);

/** Held for fewer workouts, a stop may only be this month's plan. */
export const HELD = 4;

/** The lift to open next: the longest-held stop among those that can be opened alone. */
export const toOpen = (list: Stop[], equipment: (template: string) => string | undefined, busy: Set<string>) =>
  list.find((s) => s.held >= HELD && s.reps >= 5 && !busy.has(s.template) && canOpen(s.title, equipment(s.template)));
