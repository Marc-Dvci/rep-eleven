import { describe, expect, it } from "vitest";
import published from "../../data/published.json";
import { day, headline, heldFor, left, load, meaning, plain, range, step, weight } from "../../src/app/words";
import { count } from "../../src/core/stacks";
import { set, times } from "./make";

const counts = (tens: number, elevens: number) =>
  count([...times(tens, () => set(10)), ...times(elevens, () => set(11))]);

describe("the words on the page", () => {
  it("say where the sets stop, and what comes after", () => {
    expect(headline(counts(1384, 72), 10)).toBe("You stopped at 10 on 1,384 sets. You did 11 on 72.");
    expect(headline(counts(30, 0), 10)).toBe("You stopped at 10 on 30 sets. You never did 11.");
    expect(headline(counts(25, 24), undefined)).toBe("Your sets don't pile up at one number.");
    expect(headline(counts(19, 4), undefined)).toBe("23 sets so far. Too few to show where you stop.");
    expect(headline(count([]), undefined)).toContain("No sets yet");
  });
  it("compare them with sets at the limit, as published logs show them", () => {
    // Two in seven of the sets that end at 10 or 11: 400 here, 1,528 in the example.
    expect(meaning(counts(380, 20), 10)).toContain("about 110 would have stopped at 11, judging by all-out sets in");
    expect(meaning(counts(1485, 43), 10)).toContain("about 440 would have stopped at 11");
    expect(meaning(counts(380, 20), 10)).toContain("the plan, or a box ticked with last time's number.");
    expect(meaning(counts(380, 0), 10)).toContain("The log can't say how many reps you had left.");
    expect(meaning(counts(380, 0), 10, 2.5)).toMatch(
      /By your own RPE, you had two or three reps left\. An open set checks that\.$/,
    );
    expect([0, 0.5, 1, 3].map(left)).toEqual(["no rep", "a rep at most", "one rep", "three reps"]);
    expect(meaning(counts(25, 24), undefined)).toContain("wherever the muscle gives out");
    expect(meaning(counts(19, 4), undefined)).toContain("once 20 sets have ended at the same number");
    expect(meaning(counts(10, 9), 15)).toContain("your 15s look planned");
  });
  it("name a small stack for what it is", () => {
    const hill = count([9, 10, 11, 15].flatMap((reps, i) => times([300, 320, 300, 40][i]!, () => set(reps))));
    expect(headline(hill, undefined)).toBe("Your sets don't pile up at one number.");
    expect(meaning(hill, undefined)).toContain("Only your 15s stand out, and they are a small part of your log.");
  });
  it("speak of a lean when many sets end beside the tallest stack", () => {
    const leaning = count([8, 9, 10, 11, 12].flatMap((reps, i) => times([60, 90, 252, 80, 70][i]!, () => set(reps))));
    expect(headline(leaning, undefined)).toBe("Your sets lean towards 10, without stopping there.");
    expect(meaning(leaning, undefined)).toContain("252 sets ended at 10, and many others just before or after it.");
  });
  it("don't read anything into sets of five, which follow a programme", () => {
    const fives = count(times(170, () => set(5)));
    expect(meaning(fives, 5)).toContain("Sets of five usually follow a programme");
    expect(meaning(fives, 5)).not.toContain("planned");
  });
  it("don't count missing 11s when there are nearly as many as at the limit", () => {
    expect(meaning(counts(100, 30), 10)).toContain("So your 10s look planned, or ticked with last time's number.");
    expect(meaning(counts(100, 30), 10)).not.toContain("would have stopped");
  });
  it("stay short enough to read at a glance", () => {
    for (const habit of [8, 10, 12, 15]) expect(meaning(counts(1485, 43), habit).length).toBeLessThan(290);
  });
  it("never say how many reps were left", () => {
    for (const habit of [10, 15])
      expect(meaning(counts(380, 20), habit)).toContain("The log can't say how many reps you had left");
  });
  it.each([
    [8, 3 / 2],
    [10, 5 / 2],
    [12, 3],
  ] as const)("round the published figure for %i fairly", (reps, said) => {
    expect(Math.abs(published.perNext[reps].limit - said)).toBeLessThanOrEqual(0.15);
  });
  it("give weights in the lifter's own unit, and the next one on the rack", () => {
    expect(weight(62.5, "kg")).toBe("62.5\u00a0kg");
    expect(weight(61.235, "lbs")).toBe("135\u00a0lb");
    expect(step("kg", "machine")).toBe(2.5);
    expect([8, 20, 22.5, 24, 40].map((kg) => step("kg", "dumbbell", kg))).toEqual([1, 2, 2.5, 2, 2]);
    expect([load(0, "kg"), load(20, "kg"), load(18, "kg", true), load(0, "kg", true)]).toEqual([
      "body weight",
      "20\u00a0kg",
      "18\u00a0kg of help",
      "no help",
    ]);
    expect(weight(step("lbs", "dumbbell"), "lbs")).toBe("5\u00a0lb");
  });
  it("give a date its year once it is far away", () => {
    const now = new Date(2026, 11, 30).getTime();
    expect(day(new Date(2026, 11, 26).getTime(), now)).toBe("26 December");
    expect(day(new Date(2025, 10, 2).getTime(), now)).toBe("2 November 2025");
  });
  it("name a lift and its run the way people do", () => {
    expect(plain("Leg Extension (Machine)")).toBe("Leg Extension");
    expect([0, 1, 12].map(heldFor)).toEqual(["just passed it", "1 workout", "12 workouts"]);
  });
  it("say where sets without a stop end, leaving out the rare ones", () => {
    const spread = (reps: number[]) => count(reps.map((r) => set(r)));
    expect(range(spread([2, ...times(40, (i) => 6 + (i % 5)), 19]))).toBe("from 6 to 10");
    expect(range(spread([15, 18, 22, 30]))).toBe("from 15 to 20 or more");
  });
  it("rest on published counts that add up", () => {
    for (const side of [published.easy, published.limit])
      expect(side.counts.reduce((a, b) => a + b, 0)).toBe(side.sets);
  });
});
