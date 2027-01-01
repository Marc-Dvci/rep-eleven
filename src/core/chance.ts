import { assisted, DAY, type Session } from "./log";
import { daysByLift, HELD } from "./lifts";
import { LONGEST } from "./stacks";

/** A set that went well past its stop without being asked to: an open set by chance. */
export interface Chance {
  template: string;
  title: string;
  /** Where the workouts before it had stopped, all of them. */
  reps: number;
  got: number;
  kg: number;
  start: number;
  /** Whether those workouts used exactly this weight. Otherwise they used less. */
  same: boolean;
  /** Whether the next workout stopped at the old number again, with no more weight. */
  back: boolean;
}

/** One rep more can be a good day. Two or more, days later and with no less weight, were there before. */
const PAST = 2;
/** After a longer break, new strength could explain the reps. */
const BREAK = 14 * DAY;
/** A much heavier weight or twice the reps is more likely a slip of the thumb, or another machine. */
const HEAVIER = 1.25;

/** The set of a log that went furthest past a stop held for four workouts in a row, the latest one among equals. */
export function byChance(sessions: Session[], now: number): Chance | undefined {
  const all: Chance[] = [];
  for (const [template, days] of daysByLift(sessions, now))
    days.forEach((day, i) => {
      if (assisted(day.title)) return;
      const before = days.slice(i + 1, i + 1 + HELD);
      const [last] = before;
      if (!last || before.length < HELD || day.start - last.start > BREAK) return;
      const reps = last.most;
      const most = Math.max(...before.map((d) => d.kg));
      if (reps < 5 || reps >= LONGEST || last.kg <= 0 || before.some((d) => d.most !== reps)) return;
      const [best] = day.work
        .filter((s) => s.kg >= most && s.kg <= last.kg * HEAVIER)
        .sort((a, b) => b.reps - a.reps || b.kg - a.kg);
      if (!best || best.reps < reps + PAST || best.reps > reps * 2) return;
      const after = days[i - 1];
      all.push({
        template,
        title: day.title,
        reps,
        got: best.reps,
        kg: best.kg,
        start: day.start,
        same: before.every((d) => d.kg === best.kg),
        back: !!after && after.most <= reps && after.kg <= best.kg,
      });
    });
  return all.sort((a, b) => b.got - b.reps - (a.got - a.reps) || b.start - a.start)[0];
}
