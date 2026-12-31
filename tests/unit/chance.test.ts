import { describe, expect, it } from "vitest";
import { byChance } from "../../src/core/chance";
import { DAY, toSession, type Session } from "../../src/core/log";
import { exampleLog } from "../../src/example/log";
import { day, NOW, set, times } from "./make";

const three = (reps: number, kg = 40) => times(3, () => set(reps, kg));
/** Four workouts at ten, a week apart, ending `ago` days before now. */
const stopped = (ago: number, kg = 40, template = "ext"): Session[] =>
  times(4, (i) => day(ago + 7 * i, three(10, kg), template, template));

describe("an open set by chance", () => {
  it("is a set two reps or more past a stop held for four workouts", () => {
    expect(byChance([day(3, [set(10), set(14)]), ...stopped(10)], NOW)).toEqual({
      template: "ext",
      title: "Leg Extension (Machine)",
      reps: 10,
      got: 14,
      kg: 40,
      start: NOW - 3 * DAY,
      same: true,
      back: false,
    });
    expect(byChance([day(3, [set(12)]), ...stopped(10)], NOW)?.got).toBe(12);
    expect(byChance([day(3, [set(11)]), ...stopped(10)], NOW)).toBeUndefined();
  });
  it("counts with a heavier weight, and never with a lighter one", () => {
    expect(byChance([day(3, [set(13, 45)]), ...stopped(10)], NOW)).toMatchObject({ kg: 45, same: false });
    expect(byChance([day(3, [set(13, 37.5)]), ...stopped(10)], NOW)).toBeUndefined();
    const lighterBefore = [day(3, [set(13)]), ...stopped(10).slice(0, 3), day(31, three(10, 45))];
    expect(byChance(lighterBefore, NOW)).toBeUndefined();
  });
  it.each([
    ["a break of more than two weeks", [day(3, [set(14)]), ...stopped(18)]],
    ["only three workouts before", [day(3, [set(14)]), ...stopped(10).slice(0, 3)]],
    ["one of them ending elsewhere", [day(3, [set(14)]), ...stopped(10).slice(0, 3), day(31, three(9))]],
    ["a weight a quarter heavier", [day(3, [set(14, 51)]), ...stopped(10)]],
    ["more than twice the reps", [day(3, [set(21)]), ...stopped(10)]],
    ["a lift without weight", [day(3, [set(14, 0)]), ...stopped(10, 0)]],
  ])("is not seen after %s", (_, log) => expect(byChance(log, NOW)).toBeUndefined());
  it("says when the next workout went back to the old number", () => {
    const log = [day(10, [set(14)]), ...stopped(17)];
    expect(byChance([day(3, three(10)), ...log], NOW)?.back).toBe(true);
    expect(byChance([day(3, three(13)), ...log], NOW)?.back).toBe(false);
    expect(byChance([day(3, three(10, 45)), ...log], NOW)?.back).toBe(false);
  });
  it("shows the one that went furthest, and the latest among equals", () => {
    const at = (ago: number, got: number, name: string) => [
      day(ago, [set(got)], name, name),
      ...stopped(ago + 7, 40, name),
    ];
    expect(byChance([...at(3, 12, "row"), ...at(60, 15, "curl"), ...at(30, 15, "fly")], NOW)?.template).toBe("fly");
  });
});

describe("the example log", () => {
  it("has one lift taken to the limit, whose sets end anywhere", () => {
    const reps = exampleLog(NOW)
      .map(toSession)
      .flatMap((s) => s.lifts.filter((l) => l.title === "Pull Up").flatMap((l) => l.sets.map((x) => x.reps)));
    expect(new Set(reps).size).toBeGreaterThan(5);
    expect(Math.min(...reps)).toBeGreaterThanOrEqual(2);
  });
});
