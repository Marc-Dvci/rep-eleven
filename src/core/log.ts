/** A set as it was logged. */
export interface LoggedSet {
  type: string;
  /** Kilograms, zero for an exercise without weight. */
  kg: number;
  reps: number;
  rpe?: number;
}
export interface Lift {
  /** Hevy's exercise ID. */
  template: string;
  title: string;
  /** In the order they were done. */
  sets: LoggedSet[];
}
export interface Session {
  id: string;
  title: string;
  /** Start, in milliseconds. */
  start: number;
  lifts: Lift[];
}

/** The parts of a Hevy workout that matter here. */
export interface HevyWorkout {
  id: string;
  title?: string;
  start_time: string;
  exercises: {
    title: string;
    exercise_template_id: string;
    sets: { type?: string; weight_kg?: number | null; reps?: number | null; rpe?: number | null }[];
  }[];
}

/** Keeps the sets that were counted in repetitions. An exercise logged twice in one workout becomes one lift. */
export function toSession(workout: HevyWorkout): Session {
  const lifts = new Map<string, Lift>();
  for (const e of workout.exercises) {
    const lift = lifts.get(e.exercise_template_id) ?? { template: e.exercise_template_id, title: e.title, sets: [] };
    for (const s of e.sets)
      if (s.reps && s.reps >= 1)
        lift.sets.push({
          type: s.type ?? "normal",
          kg: Math.max(0, s.weight_kg ?? 0),
          reps: Math.round(s.reps),
          ...(s.rpe ? { rpe: s.rpe } : {}),
        });
    if (lift.sets.length > 0) lifts.set(lift.template, lift);
  }
  return {
    id: workout.id,
    title: workout.title ?? "",
    start: Date.parse(workout.start_time),
    lifts: [...lifts.values()],
  };
}

/** On an assisted lift, the logged weight is help: more of it makes the set easier. */
export const assisted = (title: string): boolean => /assisted/i.test(title);

/** Share of the day's heaviest weight from which a set counts as work. Lighter ones are warm-ups, marked or not. */
const WORK = 0.9;
export function workingSets(lift: Lift): LoggedSet[] {
  const sets = lift.sets.filter((s) => s.type !== "warmup");
  if (assisted(lift.title)) {
    const least = Math.min(...sets.map((s) => s.kg));
    return sets.filter((s) => s.kg * WORK <= least);
  }
  const top = Math.max(0, ...sets.map((s) => s.kg));
  return sets.filter((s) => s.kg >= WORK * top);
}

export const DAY = 86_400_000;
