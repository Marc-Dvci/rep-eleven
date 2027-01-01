import { assisted, DAY, workingSets, type LoggedSet, type Session } from "./log";
import { atLimit, LONGEST } from "./stacks";

/** One lift in one workout. */
export interface Day {
  title: string;
  start: number;
  /** The heaviest working weight in kilograms, or the least help on an assisted lift. */
  kg: number;
  /** Reps of the longest working set. */
  most: number;
  work: LoggedSet[];
  /** A set, lighter ones included, was marked as taken to the limit. */
  allOut: boolean;
}

/** Every lift of a log, with its workouts, the latest first. */
export function daysByLift(sessions: Session[], now: number): Map<string, Day[]> {
  const days = new Map<string, Day[]>();
  for (const s of [...sessions].sort((a, b) => b.start - a.start)) {
    if (s.start > now) continue;
    for (const lift of s.lifts) {
      const work = workingSets(lift);
      if (work.length === 0) continue;
      const day: Day = {
        title: lift.title,
        start: s.start,
        kg: (assisted(lift.title) ? Math.min : Math.max)(...work.map((w) => w.kg)),
        most: Math.max(...work.map((w) => w.reps)),
        work,
        allOut: lift.sets.some((x) => x.type !== "warmup" && atLimit(x)),
      };
      days.set(lift.template, [...(days.get(lift.template) ?? []), day]);
    }
  }
  return days;
}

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
  /** Working sets in the run, and those that ended exactly at the stop. */
  sets: number;
  exact: number;
  /** Whether the lifter already takes these sets to the limit, by their own marks. */
  spent: boolean;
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

/** Whether a lift has a stop at all: at least half of its sets end exactly there. Sets that end anywhere have none. */
export const settled = (s: Stop): boolean => s.exact > 0 && s.exact * 2 >= s.sets;

/** Most workouts of a run have a set marked as failure or RPE 9.5 and up, or two of the latest three do. */
function isSpent(run: Day[]): boolean {
  const marked = (days: Day[]) => days.filter((d) => d.allOut).length;
  return marked(run) * 2 >= run.length || marked(run.slice(0, 3)) >= 2;
}

/** The current lifts of a log: those with a stop first, the longest-held at the top. */
export function stops(sessions: Session[], now: number): Stop[] {
  const out: Stop[] = [];
  for (const [template, all] of daysByLift(sessions, now)) {
    const recent = all.filter((d) => d.start >= now - CURRENT_DAYS * DAY).slice(0, LATEST);
    const [latest] = all;
    if (!latest || recent.length < MIN_SESSIONS) continue;
    const reps = mostCommon(recent.map((d) => d.most));
    const past = all.findIndex((d) => d.most > reps);
    const run = past < 0 ? all : all.slice(0, past);
    const first = run.at(-1);
    const days = run.length > 0 ? run : recent;
    const work = days.flatMap((d) => d.work);
    out.push({
      template,
      title: latest.title,
      reps,
      held: run.length,
      since: first?.start ?? latest.start,
      from: first?.kg ?? latest.kg,
      to: latest.kg,
      sets: work.length,
      exact: work.filter((w) => w.reps === reps).length,
      spent: isSpent(days),
    });
  }
  return out.sort(
    (a, b) =>
      Number(settled(b)) - Number(settled(a)) || b.held - a.held || b.sets - a.sets || a.title.localeCompare(b.title),
  );
}

/** Equipment on which a last set can end alone: the weight can be put down at any point. */
const SAFE = new Set(["machine", "dumbbell"]);
/** Lifts whose form gives way before the muscle does, and those that end with the weight above the lifter. */
const NOT_ALONE =
  /deadlift|squat|good morning|clean|snatch|swing|thruster|lunge|step.?up|leg press|overhead press|shoulder press|arnold|(bench|floor) press.*dumbbell/i;
export const canOpen = (title: string, equipment: string | undefined): boolean =>
  SAFE.has(equipment ?? "") && !NOT_ALONE.test(title);

/** Held for fewer workouts, a stop may only be this month's plan. */
export const HELD = 4;

/** A stop that has lasted, with most sets ending exactly there. */
export const firm = (s: Stop): boolean => s.held >= HELD && settled(s);

/** Whether an open set could say something about a lift: it can be done alone, and its sets don't go to the limit already. */
export const worthOpening = (s: Stop, equipment: string | undefined): boolean =>
  s.reps >= 5 && s.reps < LONGEST && !s.spent && canOpen(s.title, equipment);

/**
 * The lift to open next: the longest-held firm stop among those that can be opened alone. Without one, the lift that comes nearest: two sets in five
 * end at the same number, and the latest workout didn't go past it. Below that, the later sets only get shorter as the lifter tires. An open set says what such a number is worth.
 */
export function toOpen(
  list: Stop[],
  equipment: (template: string) => string | undefined,
  busy: Set<string>,
): Stop | undefined {
  const free = list.filter((s) => !busy.has(s.template) && worthOpening(s, equipment(s.template)));
  const best = free.find(firm);
  // One open set at a time is enough when the next one would be a guess.
  if (best || busy.size > 0) return best;
  return free
    .filter((s) => s.held > 0 && s.exact * 5 >= s.sets * 2)
    .sort((a, b) => b.held - a.held || b.exact - a.exact)[0];
}

/** The lift that could be opened after the fewest workouts, for a log without a current one. */
export function soonest(
  sessions: Session[],
  equipment: (template: string) => string | undefined,
  now: number,
): { title: string; missing: number } | undefined {
  const [best] = [...daysByLift(sessions, now)]
    .filter(([template, [latest]]) => latest && canOpen(latest.title, equipment(template)))
    .map(([, days]) => ({
      title: days[0]?.title ?? "",
      missing: MIN_SESSIONS - days.filter((d) => d.start >= now - CURRENT_DAYS * DAY).length,
      all: days.length,
    }))
    .filter((d) => d.missing > 0)
    .sort((a, b) => a.missing - b.missing || b.all - a.all);
  return best && { title: best.title, missing: best.missing };
}
