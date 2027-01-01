import { describe, expect, it } from "vitest";
import { canOpen, firm, settled, soonest, stops, toOpen } from "../../src/core/lifts";
import { DAY } from "../../src/core/log";
import { day, NOW, set, times } from "./make";

const three = (reps: number, kg = 40) => times(3, () => set(reps, kg));

describe("where a lift stops", () => {
  it("counts the workouts in a row that never went past it", () => {
    const log = [
      ...times(6, (i) => day(3 + 7 * i, three(10, 45 - i))),
      day(60, [set(10, 38), set(12, 38)]),
      day(67, three(10, 38)),
    ];
    expect(stops(log, NOW)).toEqual([
      {
        template: "ext",
        title: "Leg Extension (Machine)",
        reps: 10,
        held: 6,
        since: NOW - 38 * DAY,
        from: 40,
        to: 45,
        sets: 18,
        exact: 18,
        spent: false,
      },
    ]);
  });
  it("lets a workout with fewer reps stay in the run, and ends it at one more rep", () => {
    const log = [day(1, three(10)), day(8, three(9)), day(15, three(10)), day(22, [set(11), set(10)])];
    expect(stops(log, NOW)[0]).toMatchObject({ reps: 10, held: 3 });
    expect(stops([day(0, [set(14)]), ...log.map((s) => ({ ...s, start: s.start - DAY }))], NOW)[0]).toMatchObject({
      reps: 10,
      held: 0,
    });
  });
  it("needs three workouts in the last eight weeks, and doesn't look ahead", () => {
    expect(stops([day(1, three(10)), day(8, three(10))], NOW)).toEqual([]);
    expect(stops([day(1, three(10)), day(8, three(10)), day(57, three(10))], NOW)).toEqual([]);
    expect(stops([day(-1, three(10)), day(1, three(10)), day(8, three(10))], NOW)).toEqual([]);
  });
  it("puts the longest-held stop first, whatever the order of the log", () => {
    const log = [
      ...times(4, (i) => day(2 + i, three(8), "press", "Chest Press (Machine)")),
      ...times(9, (i) => day(2 + i, three(12))),
    ];
    expect(stops(log, NOW).map((s) => s.held)).toEqual([9, 4]);
    expect(stops([...log].reverse(), NOW)).toEqual(stops(log, NOW));
  });
  it("needs half of the sets to end exactly there, and lists the others last", () => {
    const tired = (i: number) => day(2 + i, [set(10), set(8 + (i % 2)), set(7)], "fly", "Chest Fly (Machine)");
    const half = (i: number) => day(2 + i, [set(12), set(12), set(9), set(8)], "row", "Seated Row (Machine)");
    const list = stops([...times(9, tired), ...times(5, half)], NOW);
    expect(list.map((s) => [s.template, s.exact, s.sets, settled(s)])).toEqual([
      ["row", 10, 20, true],
      ["fly", 9, 27, false],
    ]);
  });
  it("ignores lighter sets, which are warm-ups", () => {
    const log = times(4, (i) => day(2 + i, [set(20, 15), ...three(10)]));
    expect(stops(log, NOW)[0]).toMatchObject({ reps: 10, held: 4 });
  });
});

describe("the lift to open", () => {
  it.each([
    ["Leg Extension (Machine)", "machine", true],
    ["Bicep Curl (Dumbbell)", "dumbbell", true],
    ["Bench Press (Barbell)", "barbell", false],
    ["Squat (Machine)", "machine", false],
    ["Romanian Deadlift (Dumbbell)", "dumbbell", false],
    ["Dumbbell Step Up", "dumbbell", false],
    ["My own exercise", undefined, false],
    ["Leg Press (Machine)", "machine", false],
    ["Bench Press (Dumbbell)", "dumbbell", false],
    ["Shoulder Press (Dumbbell)", "dumbbell", false],
    ["Chest Press (Machine)", "machine", true],
    ["Lateral Raise (Dumbbell)", "dumbbell", true],
  ])("%s on %s: %s", (title, equipment, yes) => expect(canOpen(title, equipment)).toBe(yes));

  const held = (n: number, template: string, reps = 10) => times(n, (i) => day(1 + i, three(reps), template, template));
  const list = stops([...held(12, "bench"), ...held(9, "curl"), ...held(6, "fly"), ...held(3, "row")], NOW);
  const equipment = (t: string) => (t === "bench" ? "barbell" : "machine");
  it("is the longest-held stop on equipment where a set can end alone", () => {
    expect(toOpen(list, equipment, new Set())?.template).toBe("curl");
  });
  it("skips a lift that has its open set already, and stops held for only a few workouts", () => {
    expect(toOpen(list, equipment, new Set(["curl"]))?.template).toBe("fly");
    expect(toOpen(list, equipment, new Set(["curl", "fly"]))).toBeUndefined();
    expect(toOpen(stops(held(3, "row"), NOW), equipment, new Set())?.template).toBe("row");
    for (const reps of [3, 20, 30])
      expect(toOpen(stops(held(8, "other", reps), NOW), equipment, new Set())).toBeUndefined();
  });
  it("is never one whose sets go to failure already", () => {
    const log = (marked: number, more: object, kg = 40) =>
      times(8, (i) => day(1 + i, i < marked ? [set(10), set(10), set(10, kg, more)] : three(10)));
    const open = (sessions: ReturnType<typeof log>) => toOpen(stops(sessions, NOW), equipment, new Set());
    expect(open(log(0, {}))).toMatchObject({ reps: 10, spent: false });
    expect(open(log(1, { type: "failure" }))).toMatchObject({ reps: 10 });
    expect(open(log(8, { type: "failure" }))).toBeUndefined();
    expect(open(log(8, { rpe: 10 }))).toBeUndefined();
    expect(open(log(8, { rpe: 8 }))).toMatchObject({ reps: 10 });
    expect(open(log(2, { type: "failure" })), "two of the latest three").toBeUndefined();
    expect(open(log(8, { type: "failure" }, 30)), "on a lighter last set").toBeUndefined();
  });
  it("is never one whose sets end anywhere", () => {
    const tired = times(9, (i) => day(1 + i, [set(10), set(8), set(7)], "press", "Chest Press (Machine)"));
    expect(toOpen(stops(tired, NOW), equipment, new Set())).toBeUndefined();
  });
  it("is the nearest one when no stop is firm, never one that was just passed", () => {
    const half = times(6, (i) => day(1 + i, [set(10), set(10), set(9), set(8)], "row", "Seated Row (Machine)"));
    const short = times(3, (i) => day(1 + i, three(12), "fly", "Chest Fly (Machine)"));
    const some = stops([...half, ...short], NOW);
    expect(some.filter(firm)).toEqual([expect.objectContaining({ template: "row" })]);
    expect(toOpen(stops(short, NOW), equipment, new Set())).toMatchObject({ template: "fly", held: 3 });
    expect(
      toOpen(stops([day(0, three(13), "fly", "Chest Fly (Machine)"), ...short], NOW), equipment, new Set()),
    ).toBeUndefined();
  });
});

describe("a log without a lift to open", () => {
  const equipment = (t: string) => (t === "bar" ? "barbell" : "machine");
  it("hears which lift is nearest to it", () => {
    const log = [
      day(3, three(10), "bar", "Bench Press (Barbell)"),
      day(4, three(10), "fly", "Chest Fly (Machine)"),
      day(9, three(10), "fly", "Chest Fly (Machine)"),
      day(5, three(10), "row", "Seated Row (Machine)"),
    ];
    expect(soonest(log, equipment, NOW)).toEqual({ title: "Chest Fly (Machine)", missing: 1 });
  });
  it("comes back to the lift it did most after months away, and has none with barbells only", () => {
    const old = times(8, (i) => day(150 + i, three(10), "row", "Seated Row (Machine)"));
    expect(soonest(old, equipment, NOW)).toEqual({ title: "Seated Row (Machine)", missing: 3 });
    expect(soonest([day(1, three(5), "bar", "Squat (Barbell)")], equipment, NOW)).toBeUndefined();
  });
  it("prefers the lift done more often when two are as near", () => {
    const log = [
      day(4, three(10), "fly", "Chest Fly (Machine)"),
      day(5, three(10), "row", "Seated Row (Machine)"),
      day(90, three(10), "row", "Seated Row (Machine)"),
    ];
    expect(soonest(log, equipment, NOW)).toEqual({ title: "Seated Row (Machine)", missing: 2 });
  });
  it("is offered the nearest stop with the most sets at it, when two have lasted as long", () => {
    const some = [1, 2].flatMap((i) => [
      day(i, [set(10), set(10), set(8)], "fly", "Chest Fly (Machine)"),
      day(i, three(10), "row", "Seated Row (Machine)"),
    ]);
    const log = [
      ...some,
      day(3, [set(10), set(8), set(8)], "fly", "Chest Fly (Machine)"),
      day(3, three(10), "row", "Seated Row (Machine)"),
    ];
    expect(toOpen(stops(log, NOW), equipment, new Set())).toMatchObject({ template: "row", held: 3 });
  });
});
