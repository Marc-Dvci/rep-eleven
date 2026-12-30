import { describe, expect, it } from "vitest";
import { toSession, workingSets } from "../../src/core/log";
import { set } from "./make";

const exercise = (id: string, ...sets: object[]) => ({ title: id, exercise_template_id: id, sets });

describe("a workout from Hevy", () => {
  it("keeps the sets counted in reps, in order, with their weight and effort", () => {
    const s = toSession({
      id: "w",
      title: "Legs",
      start_time: "2026-12-29T17:30:00Z",
      exercises: [
        exercise(
          "A",
          { type: "warmup", weight_kg: 20, reps: 10 },
          { type: "normal", weight_kg: 40, reps: 10, rpe: 9.5 },
        ),
        exercise("Plank", { type: "normal", duration_seconds: 60, reps: null }),
        exercise("A", { weight_kg: null, reps: 8 }),
      ],
    });
    expect(s.start).toBe(Date.parse("2026-12-29T17:30:00Z"));
    expect(s.lifts).toEqual([
      {
        template: "A",
        title: "A",
        sets: [
          { type: "warmup", kg: 20, reps: 10 },
          { type: "normal", kg: 40, reps: 10, rpe: 9.5 },
          { type: "normal", kg: 0, reps: 8 },
        ],
      },
    ]);
    expect(toSession({ id: "x", start_time: "2026-01-01T00:00:00Z", exercises: [] })).toMatchObject({
      title: "",
      lifts: [],
    });
  });
});

describe("the working sets", () => {
  const lift = (...sets: ReturnType<typeof set>[]) => workingSets({ template: "a", title: "a", sets });
  it("leave out warm-ups, whether they were marked or not", () => {
    expect(lift(set(10, 50, { type: "warmup" }), set(10, 20), set(8, 100), set(8, 90)).map((s) => s.kg)).toEqual([
      100, 90,
    ]);
    expect(lift(set(12, 89), set(8, 100))).toHaveLength(1);
  });
  it("don't take a heavy warm-up as the day's weight, and keep every set of a lift without weight", () => {
    expect(lift(set(3, 100, { type: "warmup" }), set(10, 60))).toHaveLength(1);
    expect(lift(set(12, 0), set(9, 0))).toHaveLength(2);
    expect(lift()).toEqual([]);
  });
});
