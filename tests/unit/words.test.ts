import { describe, expect, it } from "vitest";
import published from "../../data/published.json";
import { day, headline, heldFor, meaning, plain, range, step, weight } from "../../src/app/words";
import { count } from "../../src/core/stacks";
import { set, times } from "./make";

const counts = (tens: number, elevens: number) =>
  count([...times(tens, () => set(10)), ...times(elevens, () => set(11))]);

describe("the words on the page", () => {
  it("say where the sets stop, and what comes after", () => {
    expect(headline(counts(1384, 72), 10)).toBe("You stopped at 10 on 1,384 sets. You did 11 on 72.");
    expect(headline(counts(30, 0), 10)).toBe("You stopped at 10 on 30 sets. You never did 11.");
    expect(headline(counts(5, 4), undefined)).toBe("Your sets don't stop at a round number.");
    expect(headline(count([]), undefined)).toContain("No sets yet");
  });
  it("compare them with sets at the limit, as published logs show them", () => {
    expect(meaning(counts(380, 20), 10)).toContain("two 11s for every five 10s. Yours show one 11 for every 19.");
    expect(meaning(counts(380, 0), 10)).toContain("Yours show not one 11.");
    expect(meaning(counts(10, 9), undefined)).toContain("all out");
    expect(meaning(counts(10, 9), 15)).toContain("where the plan says");
  });
  it("never say how many reps were left", () => {
    for (const habit of [10, 15])
      expect(meaning(counts(380, 20), habit)).toContain("the log can't say how many reps you had left");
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
    expect([step("kg", "machine"), step("kg", "dumbbell")]).toEqual([2.5, 1]);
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
});
