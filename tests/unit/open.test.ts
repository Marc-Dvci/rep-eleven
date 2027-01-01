import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DAY } from "../../src/core/log";
import {
  answer,
  found,
  isOurs,
  nextFor,
  nextNote,
  openNote,
  tries,
  trueWeight,
  waiting,
  type PinnedNote,
} from "../../src/core/open";
import { day, NOW, set } from "./make";

const note = (content: string, ago = 5): PinnedNote => ({
  id: "n",
  exercise_template_id: "ext",
  content,
  created_at: new Date(NOW - ago * DAY).toISOString(),
});

describe("the note in Hevy", () => {
  it("says what to do, and is found again on any device", () => {
    expect(openNote(10)).toContain("don't stop at 10");
    expect(waiting([note(openNote(12))])).toMatchObject([{ template: "ext", reps: 12, since: NOW - 5 * DAY }]);
  });
  it("is never confused with the person's own notes, or with a weight already found", () => {
    expect(waiting([note("Seat on 4, don't stop at 10"), note(nextNote(10, "45 kg", 15, "40 kg"))])).toEqual([]);
    expect(isOurs(note("Seat on 4"))).toBe(false);
    expect(isOurs(note(nextNote(10, "45 kg", 15, "40 kg")))).toBe(true);
    expect(nextNote(10, "45\u00a0kg", 15, "40\u00a0kg")).toBe(
      "True set (Rep Eleven): 45 kg for 10. You did 15 at 40 kg.",
    );
  });
});

describe("a weight already found", () => {
  it("is read back from its note, in either unit", () => {
    const kilos = note(nextNote(10, "45\u00a0kg", 15, "40\u00a0kg"));
    expect(found([kilos, note(openNote(10)), note("45 kg for 10")])).toMatchObject([
      { template: "ext", weight: "45 kg", reps: 10, got: 15, at: "40 kg" },
    ]);
    const pounds = note(nextNote(8, "27.5\u00a0lb", 12, "22.5\u00a0lb"));
    expect(found([pounds])).toMatchObject([{ weight: "27.5 lb", at: "22.5 lb" }]);
    expect(found([note("True set (Rep Eleven): changed by hand")])).toEqual([]);
  });
});

describe("the answer", () => {
  const [open] = waiting([note(openNote(10))]);
  it("is the last working set of the first workout after the note", () => {
    const log = [day(1, [set(18)]), day(4, [set(20, 15), set(10), set(14)]), day(6, [set(30)])];
    expect(answer(open!, log)).toEqual({ got: 14, kg: 40, start: NOW - 4 * DAY });
  });
  it("prefers an earlier set that went further, unless it had less weight", () => {
    expect(answer(open!, [day(2, [set(16), set(11)])])?.got).toBe(16);
    expect(answer(open!, [day(2, [set(16, 37.5), set(11)])])?.got).toBe(11);
  });
  it("doesn't take a set that ended before the old stop for an answer", () => {
    const hard = day(4, [set(10), set(8)].reverse().concat(set(8, 42.5)));
    expect(answer(open!, [hard])).toBeUndefined();
    expect(tries(open!, [hard])).toEqual([{ got: 8, kg: 42.5, start: hard.start }]);
    expect(answer(open!, [hard, day(1, [set(10), set(13)])])).toMatchObject({ got: 13 });
  });
  it("doesn't take the old number for an answer, in a workout like any other or a tired one", () => {
    expect(answer(open!, [day(1, [set(10), set(10), set(10)])])).toBeUndefined();
    expect(answer(open!, [day(1, [set(10), set(10), set(9)])])).toBeUndefined();
    expect(tries(open!, [day(1, [set(10), set(10), set(10)])]).at(-1)?.got).toBe(10);
    expect(answer(open!, [day(4, [set(10), set(10)]), day(1, [set(10), set(15)])])).toMatchObject({ got: 15 });
  });
  it("waits while that lift hasn't been done again", () => {
    expect(answer(open!, [day(6, [set(10)]), day(1, [set(12)], "press")])).toBeUndefined();
    expect(answer(open!, [])).toBeUndefined();
  });
});

describe("what to do with the answer", () => {
  it("is more weight, when a plate fits", () => {
    expect(nextFor("Leg Extension (Machine)", 40, 15, 10, 2.5)).toEqual({ how: "load", kg: 45 });
    expect(nextFor("Lateral Raise (Dumbbell)", 10, 12, 10, 2)).toEqual({ how: "stay", kg: 10 });
  });
  it("is less help on an assisted lift, and never more", () => {
    const dip = "Chest Dip (Assisted)";
    expect(nextFor(dip, 18.1, 17, 12, 2.5)).toEqual({ how: "help", kg: 15 });
    expect(nextFor(dip, 20, 17, 12, 2.5)).toEqual({ how: "help", kg: 17.5 });
    expect(nextFor(dip, 2.5, 17, 12, 2.5)).toEqual({ how: "help", kg: 0 });
  });
  it("is one plate more when the body is most of the load", () => {
    expect(nextFor("Pull Up (Weighted)", 10, 10, 6, 2.5)).toEqual({ how: "load", kg: 12.5 });
    expect(nextFor("Pull Up (Weighted)", 10, 7, 6, 2.5)).toEqual({ how: "stay", kg: 10 });
    expect(nextFor("Seated Dip Machine", 10, 10, 6, 2.5)).toEqual({ how: "stay", kg: 10 });
    expect(nextFor("Pull Up", 0, 14, 10, 2.5)).toEqual({ how: "harder", kg: 2.5 });
  });
  it("is nothing when the set didn't go past the stop", () => {
    expect(nextFor("Leg Extension (Machine)", 40, 10, 10, 2.5)).toEqual({ how: "stay", kg: 40 });
  });
});

describe("an assisted lift", () => {
  const help = (reps: number, kg: number) => set(reps, kg);
  it("counts the sets with the least help as work, and takes an answer with no more help", () => {
    const [open] = waiting([note(openNote(10))]);
    const dip = (ago: number, ...sets: ReturnType<typeof set>[]) => day(ago, sets, "ext", "Chest Dip (Assisted)");
    expect(answer(open!, [dip(2, help(15, 40), help(10, 20), help(13, 20))])).toMatchObject({ got: 13, kg: 20 });
    expect(answer(open!, [dip(2, help(12, 22), help(10, 20))]), "a set with more help").toBeUndefined();
  });
});

describe("the weight for a true set", () => {
  it("follows the reps that were left, down to the next plate", () => {
    expect(trueWeight(40, 15, 10, 2.5)).toBe(45);
    expect(trueWeight(12, 13, 10, 1)).toBe(12);
    expect(trueWeight(12, 14, 10, 1)).toBe(13);
  });
  it("goes up by a fifth at most, stays when nothing was left, and knows body weight", () => {
    expect(trueWeight(50, 40, 10, 2.5)).toBe(60);
    expect(trueWeight(50, 10, 10, 2.5)).toBe(50);
    expect(trueWeight(50, 8, 10, 2.5)).toBe(50);
    expect(trueWeight(0, 20, 10, 2.5)).toBe(0);
  });
  it("is never lighter than today and never drops when more reps were left", () => {
    const kg = fc.double({ min: 1, max: 300, noNaN: true });
    fc.assert(
      fc.property(kg, fc.integer({ min: 1, max: 60 }), fc.integer({ min: 5, max: 15 }), (w, got, reps) => {
        const next = trueWeight(w, got, reps, 2.5);
        expect(next).toBeGreaterThanOrEqual(w);
        expect(next).toBeLessThanOrEqual(w * 1.2 + 1e-9);
        expect(trueWeight(w, got + 1, reps, 2.5)).toBeGreaterThanOrEqual(next);
      }),
    );
  });
});
