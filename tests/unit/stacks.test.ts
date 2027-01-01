import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import published from "../../data/published.json";
import {
  allSets,
  atLimit,
  count,
  habit,
  HABIT,
  height,
  lean,
  LONGEST,
  others,
  ownProof,
  saidLeft,
} from "../../src/core/stacks";
import { day, set, times } from "./make";

describe("the stacks", () => {
  it("count each working set once, long ones together at the end", () => {
    const counts = count([set(10), set(10), set(11), set(20), set(35)]);
    expect([counts[10], counts[11], counts[LONGEST]]).toEqual([2, 1, 2]);
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 60 })), (reps) => {
        expect(count(reps.map((r) => set(r))).reduce((a, b) => a + b, 0)).toBe(reps.length);
      }),
    );
  });
  it("can be made for one lift", () => {
    const log = [day(1, [set(10), set(10)]), day(2, [set(8)], "press")];
    expect(allSets(log)).toHaveLength(3);
    expect(allSets(log, "press").map((s) => s.reps)).toEqual([8]);
  });
});

describe("a habit", () => {
  const log = (entries: Record<number, number>) =>
    count(Object.entries(entries).flatMap(([reps, n]) => times(n, () => set(Number(reps)))));
  it("isn't the top of a log that is spread evenly, only because nothing comes after it", () => {
    const spread = log({ 6: 25, 7: 28, 8: 30, 9: 27, 10: 31, 11: 28, 12: 29, 13: 43 });
    expect(habit(spread)).toBeUndefined();
    expect(others(spread, undefined)).toEqual([]);
    expect(lean(spread)).toBeUndefined();
  });
  it("is told from a lean, which has many sets on both sides", () => {
    const leaning = log({ 8: 60, 9: 90, 10: 252, 11: 80, 12: 70 });
    expect(habit(leaning)).toBeUndefined();
    expect(lean(leaning)).toBe(10);
    expect(lean(log({ 9: 20, 10: 200, 11: 10 })), "a habit is more than a lean").toBeUndefined();
  });
  it("is the tallest stack that stands three times above its neighbours", () => {
    expect(habit(log({ 9: 20, 10: 200, 11: 10, 12: 90 }))).toBe(10);
    expect(habit(log({ 7: 5, 8: 60, 9: 5, 12: 150, 13: 2 }))).toBe(12);
  });
  it("holds at least a tenth of the log: a small stack on the side of a hill is none", () => {
    const hill = { 6: 700, 7: 900, 8: 1300, 9: 1400, 10: 1800, 11: 1100, 12: 900, 13: 90, 14: 30, 15: 110, 16: 18 };
    expect(habit(log(hill))).toBeUndefined();
    expect(lean(log(hill))).toBeUndefined();
    expect(others(log(hill), undefined)).toEqual([15]);
    expect(habit(log({ 9: 5, 10: 100, 11: 5, 20: 800 }))).toBe(10);
    expect(habit(log({ 9: 5, 10: 100, 11: 5, 20: 900 }))).toBeUndefined();
  });
  it("isn't found in reps that scatter, in a handful of sets, or below five reps", () => {
    expect(habit(log({ 6: 40, 7: 45, 8: 50, 9: 40, 10: 42, 11: 30 }))).toBeUndefined();
    expect(habit(log({ 10: 19 }))).toBeUndefined();
    expect(habit(log({ 10: 20 }))).toBe(10);
    expect(habit(log({ 3: 300 }))).toBeUndefined();
    expect(habit(count([]))).toBeUndefined();
  });
  it("starts exactly at three times", () => {
    expect(height(log({ 9: 9, 10: 29, 11: 9 }), 10)).toBe(HABIT);
    expect(habit(log({ 9: 9, 10: 29, 11: 9 }))).toBe(10);
    expect(habit(log({ 9: 9, 10: 28, 11: 9 }))).toBeUndefined();
  });
  it("is absent from published sets taken to the limit, and plain in the easy ones", () => {
    expect(habit([0, ...published.limit.counts])).toBeUndefined();
    expect(habit([0, ...published.easy.counts])).toBe(12);
    expect(height([0, ...published.easy.counts], 10)).toBeGreaterThan(5 * height([0, ...published.limit.counts], 10));
  });
});

describe("the lifter's own proof", () => {
  it("compares marked sets with the others, when there are enough of both", () => {
    const limit = [...times(20, () => set(10, 40, { type: "failure" })), ...times(12, () => set(11, 40, { rpe: 10 }))];
    const others = times(40, () => set(10, 40, { rpe: 8 }));
    expect(ownProof([...limit, ...others], 10)).toEqual({
      limit: { sets: 32, at: 20, next: 12 },
      others: { sets: 40, at: 40, next: 0 },
    });
    expect(ownProof([...limit.slice(3), ...others], 10)).toBeUndefined();
    expect(ownProof([...limit, ...others.slice(11)], 10)).toBeUndefined();
  });
  it("needs twenty all-out sets that got that far, not five", () => {
    const at = (ten: number, eleven: number) => [
      ...times(ten, () => set(10, 40, { type: "failure" })),
      ...times(eleven, () => set(11, 40, { type: "failure" })),
      ...times(30, () => set(6, 40, { type: "failure" })),
      ...times(700, () => set(10)),
    ];
    expect(ownProof(at(5, 1), 10)).toBeUndefined();
    expect(ownProof(at(16, 4), 10)).toMatchObject({ limit: { at: 16, next: 4 } });
  });
  it("stays silent when the lifter's own sets don't show it", () => {
    const none = times(40, () => set(6, 40, { type: "failure" }));
    const plain = [...times(112, () => set(10)), ...times(23, () => set(11))];
    expect(ownProof([...none, ...plain], 10), "no all-out set got that far").toBeUndefined();
    const same = [
      ...times(40, () => set(10, 40, { type: "failure" })),
      ...times(1, () => set(11, 40, { type: "failure" })),
    ];
    expect(ownProof([...same, ...plain], 10), "the all-out sets end there more often").toBeUndefined();
  });
  it("takes RPE 9.5 as the limit, and 9 as a rep in reserve", () => {
    expect([9, 9.5, 10].map((rpe) => atLimit(set(8, 40, { rpe })))).toEqual([false, true, true]);
    expect(atLimit(set(8))).toBe(false);
  });
});

describe("the reps left by the lifter's own count", () => {
  const rated = (n: number, rpe?: number, reps = 10) =>
    Array.from({ length: n }, () => ({ type: "normal", kg: 40, reps, ...(rpe ? { rpe } : {}) }));
  it("come from the middle RPE of the sets that ended at the stop", () => {
    expect(saidLeft([...rated(4, 7), ...rated(5, 8), ...rated(2, 9), ...rated(9, 10, 6)], 10)).toBe(2);
  });
  it("are not quoted when few sets were rated", () => {
    expect(saidLeft(rated(4, 8), 10)).toBeUndefined();
    expect(saidLeft([...rated(6, 8), ...rated(30)], 10)).toBeUndefined();
    expect(saidLeft(rated(50), 10)).toBeUndefined();
  });
});
