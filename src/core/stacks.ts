import { workingSets, type LoggedSet, type Session } from "./log";

/** Sets by their number of reps: `counts[10]` sets ended at ten. */
export type Counts = number[];
/** Longer sets are counted together at the end of the row. */
export const LONGEST = 20;

export function count(sets: LoggedSet[]): Counts {
  const counts: Counts = Array.from({ length: LONGEST + 1 }, () => 0);
  for (const s of sets) {
    const n = Math.min(LONGEST, s.reps);
    counts[n] = (counts[n] ?? 0) + 1;
  }
  return counts;
}

/** Every working set of a log, or of one lift. */
export const allSets = (sessions: Session[], template?: string): LoggedSet[] =>
  sessions.flatMap((s) => s.lifts.filter((l) => !template || l.template === template).flatMap(workingSets));

/** How far a rep count stands above the counts on both sides of it. One is level ground. */
export const height = (counts: Counts, reps: number): number =>
  ((counts[reps] ?? 0) + 1) / (((counts[reps - 1] ?? 0) + (counts[reps + 1] ?? 0)) / 2 + 1);

/**
 * A stack is a habit when it stands at least three times above its neighbours. In published logs, sets taken to the limit stay below
 * that at every round number (scripts/build_pages.ts writes the method page from data/published.json).
 */
export const HABIT = 3;
export const FEWEST = 20;
/** Below five reps, the plan decides: nobody logs a six when the programme says five heavy ones. */
const LOWEST = 5;
/** A smaller part of the log than this says nothing about how somebody trains. */
const SHARE = 0.1;

/** A stack that stands out on both sides. The longest sets of a spread log have nothing after them, and that alone makes no habit. */
const standsOut = (counts: Counts, n: number, fewest: number, over: number): boolean => {
  const c = counts[n] ?? 0;
  return c >= fewest && height(counts, n) >= over && c >= 1.5 * (counts[n - 1] ?? 0) && c >= 1.5 * (counts[n + 1] ?? 0);
};

const tallest = (counts: Counts, fewest: number, over: number): number | undefined => {
  const least = Math.max(fewest, SHARE * counts.reduce((a, b) => a + b, 0));
  let found: number | undefined;
  for (let n = LOWEST; n < LONGEST; n++)
    if (standsOut(counts, n, least, over) && (counts[n] ?? 0) > (counts[found ?? 0] ?? 0)) found = n;
  return found;
};

/** The rep count where sets stop by habit: the tallest stack that stands out. Nothing when the log has none. */
export const habit = (counts: Counts, fewest = FEWEST): number | undefined => tallest(counts, fewest, HABIT);

/** Less than a habit, and too much to call the log level: twice its neighbours. */
const LEAN = 2;
export const lean = (counts: Counts): number | undefined =>
  habit(counts) === undefined ? tallest(counts, FEWEST, LEAN) : undefined;

/** Every other rep count that stands out like the habit does, in order. */
export const others = (counts: Counts, main: number | undefined): number[] =>
  counts.flatMap((c, n) =>
    n >= LOWEST && n < LONGEST && n !== main && c > 0 && standsOut(counts, n, FEWEST, HABIT) ? [n] : [],
  );

/** Whether the lifter said that the set went to the limit. */
export const atLimit = (s: LoggedSet): boolean => s.type === "failure" || (s.rpe ?? 0) >= 9.5;

export interface OwnProof {
  /** Sets the lifter marked as taken to the limit, and the share of them that ended at the habit. */
  limit: { sets: number; at: number; next: number };
  others: { sets: number; at: number; next: number };
}
/** The lifter's own comparison: what happens at the habit when a set goes to the limit. It needs enough of both kinds. */
export function ownProof(sets: LoggedSet[], reps: number): OwnProof | undefined {
  const side = (of: LoggedSet[]) => ({
    sets: of.length,
    at: of.filter((s) => s.reps === reps).length,
    next: of.filter((s) => s.reps === reps + 1).length,
  });
  const limit = side(sets.filter(atLimit));
  const others = side(sets.filter((s) => !atLimit(s)));
  const share = ({ at, next }: OwnProof["limit"]) => at / (at + next);
  // Shown only when it does show something: fewer of the all-out sets end at the habit, of the twenty or more that reached it.
  const shows = limit.at + limit.next >= FEWEST && share(limit) < share(others);
  return limit.sets >= 30 && others.sets >= 30 && shows ? { limit, others } : undefined;
}

/** Rated sets that it takes to quote the lifter's own count. */
const RATED = 5;
/** Reps that the lifter thought were left in the sets that ended at a number, from the RPE they wrote down. Nothing when they rarely did. */
export function saidLeft(sets: LoggedSet[], reps: number): number | undefined {
  const there = sets.filter((s) => s.reps === reps && s.type !== "failure");
  const rated = there.flatMap((s) => (s.rpe ? [s.rpe] : [])).sort((a, b) => a - b);
  const middle = rated[rated.length >> 1];
  return middle !== undefined && rated.length >= RATED && rated.length * 3 >= there.length ? 10 - middle : undefined;
}
