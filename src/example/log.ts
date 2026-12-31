import { DAY, type HevyWorkout } from "../core/log";
import { openNote, type PinnedNote } from "../core/open";

/** The example log: eleven months of one lifter's training, written as Hevy would return it, ending yesterday. */
type Row = [id: string, title: string, sets: number, reps: number, from: number, to: number, step: number];
const PLAN: Record<string, Row[]> = {
  Push: [
    ["79D0BB3A", "Bench Press (Barbell)", 4, 10, 40, 60, 2.5],
    ["07B38369", "Incline Bench Press (Dumbbell)", 3, 10, 12, 20, 2],
    ["78683336", "Chest Fly (Machine)", 3, 12, 25, 45, 5],
    ["422B08F1", "Lateral Raise (Dumbbell)", 3, 12, 5, 8, 1],
    ["93A552C6", "Triceps Pushdown", 3, 12, 15, 27.5, 2.5],
  ],
  Pull: [
    ["6A6C31A5", "Lat Pulldown (Cable)", 4, 10, 35, 55, 5],
    ["F1E57334", "Dumbbell Row", 3, 10, 16, 28, 2],
    ["BE640BA0", "Face Pull", 3, 15, 12.5, 20, 2.5],
    ["37FCC2BB", "Bicep Curl (Dumbbell)", 3, 10, 8, 12, 1],
  ],
  Legs: [
    ["D04AC939", "Squat (Barbell)", 4, 8, 50, 82.5, 2.5],
    ["C7973E0E", "Leg Press (Machine)", 3, 10, 80, 150, 10],
    ["75A4F6C4", "Leg Extension (Machine)", 3, 10, 25, 45, 5],
    ["11A123F3", "Seated Leg Curl (Machine)", 3, 10, 25, 40, 5],
    ["062AB91A", "Seated Calf Raise", 3, 12, 20, 40, 5],
  ],
};
/** The one lift taken to the limit: its reps end anywhere, and climb with the months. */
const PULL_UP = { title: "Pull Up", id: "1B2B1E7C", sets: 3 };
const WARM_UP = new Set(["79D0BB3A", "D04AC939", "6A6C31A5"]);
/** The lift whose set was opened in the last leg workout. */
const OPENED = "11A123F3";
const GOT = 15;

/** The same small irregularities on every visit. */
function dice(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}

const WEEKS = 47;
const midnight = (now: number) => {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

export function exampleLog(now: number): HevyWorkout[] {
  const roll = dice(11);
  const free = dice(7);
  const out: HevyWorkout[] = [];
  const today = midnight(now);
  const names = Object.keys(PLAN);
  const total = WEEKS * 4;
  for (let i = 0; i < total; i++) {
    const back = Math.floor(((total - 1 - i) * 7) / 4) + 1;
    const name = names[i % 3] ?? "Legs";
    if (roll() < 0.06) continue; // a missed day
    const done = i / (total - 1);
    const pullUps = {
      title: PULL_UP.title,
      exercise_template_id: PULL_UP.id,
      sets: Array.from({ length: PULL_UP.sets }, (_, k) => ({
        type: "normal",
        weight_kg: null,
        reps: Math.round(6.5 + 4 * done - 1.4 * k + 2.4 * (free() - 0.5)),
      })),
    };
    const lastLegs = i > total - 1 - 3 && name === "Legs";
    out.push({
      id: `example-${back}`,
      title: name,
      start_time: new Date(today - back * DAY + 17.5 * 3_600_000).toISOString(),
      exercises: [
        ...(name === "Pull" ? [pullUps] : []),
        ...(PLAN[name] ?? []).map(([id, title, sets, reps, from, to, step]) => {
          const kg = Math.round((from + (to - from) * done) / step) * step;
          const list = Array.from({ length: sets }, (_, k) => {
            const slip = roll();
            const less = slip < 0.015 + 0.02 * k ? 1 : slip > 0.99 ? 2 : 0;
            return { type: "normal", weight_kg: kg, reps: reps - less + (roll() > 0.994 ? 1 : 0) };
          });
          if (id === OPENED && lastLegs) list[sets - 1] = { type: "normal", weight_kg: kg, reps: GOT };
          if (WARM_UP.has(id))
            list.unshift({ type: "warmup", weight_kg: Math.round((kg * 0.5) / step) * step, reps: 10 });
          return { title, exercise_template_id: id, sets: list };
        }),
      ],
    });
  }
  return out.reverse();
}

/** The note that opened that set, pinned three days before it. */
export function exampleNotes(now: number): PinnedNote[] {
  const legs = exampleLog(now).find((w) => w.title === "Legs");
  if (!legs) return [];
  const created = new Date(Date.parse(legs.start_time) - 3 * DAY).toISOString();
  return [{ id: "example", exercise_template_id: OPENED, content: openNote(10), created_at: created }];
}

export const EXAMPLE_EQUIPMENT: Record<string, string> = Object.fromEntries([
  [PULL_UP.id, "none"],
  ...Object.values(PLAN)
    .flat()
    .map(([id, title]) => [id, /Barbell/.test(title) ? "barbell" : /Dumbbell/.test(title) ? "dumbbell" : "machine"]),
]);
