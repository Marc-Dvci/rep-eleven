import { LONGEST, type Counts } from "../core/stacks";

export const KG_PER_LB = 0.45359237;
export type Unit = "kg" | "lbs";
export function weight(kg: number, unit: Unit): string {
  const n = unit === "kg" ? kg : kg / KG_PER_LB;
  // The space keeps the number and its unit on one line.
  return `${Number(n.toFixed(n % 1 > 0.04 && n % 1 < 0.96 ? 1 : 0))}\u00a0${unit === "kg" ? "kg" : "lb"}`;
}
/** The smallest jump on the rack, in kilograms. Dumbbells go up by smaller ones. */
export const step = (unit: Unit, equipment: string | undefined): number =>
  unit === "lbs" ? 5 * KG_PER_LB : equipment === "dumbbell" ? 1 : 2.5;

/** A date as people say it, with its year once that isn't obvious. */
export function day(ms: number, now = Date.now()): string {
  const far = now - ms > 300 * 86_400_000;
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    ...(far ? { year: "numeric" } : {}),
  });
}

export const plain = (title: string): string => title.replace(/ \((.*)\)$/, "");
const many = (n: number, one: string) => `${n.toLocaleString("en-GB")} ${one}${n === 1 ? "" : "s"}`;
export const sets = (n: number): string => many(n, "set");
export const workouts = (n: number): string => many(n, "workout");

/** The one thing to say first. */
export function headline(counts: Counts, habit: number | undefined): string {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return "No sets yet. Your first stack starts with your next workout.";
  if (habit === undefined) return "Your sets don't stop at a round number.";
  const next = counts[habit + 1] ?? 0;
  const passed =
    next === 0 ? `You never did ${habit + 1}.` : `You did ${habit + 1} on ${next.toLocaleString("en-GB")}.`;
  return `You stopped at ${habit} on ${sets(counts[habit] ?? 0)}. ${passed}`;
}

/**
 * How sets taken to the limit end in the logs people have published, for the median person (data/published.json): 1.5 eights for each nine,
 * 2.4 tens for each eleven, 3 twelves for each thirteen.
 */
const AT_THE_LIMIT: Record<number, string> = {
  8: "two 9s for every three 8s",
  10: "two 11s for every five 10s",
  12: "one 13 for every three 12s",
};

/** These words lead to the figures behind the sentence. */
export const LINK = "published logs";

/** What the stack means, next to what sets at the limit look like. */
export function meaning(counts: Counts, habit: number | undefined): string {
  if (habit === undefined)
    return "That is what a log looks like when sets go to the limit: they end at 7, 11, 9 or 13, wherever the muscle gives out.";
  const usual = AT_THE_LIMIT[habit];
  const next = counts[habit + 1] ?? 0;
  if (!usual)
    return "When a set goes to the limit, it ends wherever the muscle gives out. Yours end where the plan says.";
  const yours = next === 0 ? "none" : `one for every ${Math.round((counts[habit] ?? 0) / next)}`;
  return `In ${LINK}, sets taken to the limit show ${usual}. Yours show ${yours}. The plan ends your sets before the muscle does.`;
}

/** How long a lift has kept its stop. */
export const heldFor = (held: number): string => (held === 0 ? "just passed it" : workouts(held));

/** Where the sets of a lift without a stop end, leaving out the rarest tenth. */
export function range(counts: Counts): string {
  const total = counts.reduce((a, b) => a + b, 0);
  const at = (share: number) => {
    let seen = 0;
    return counts.findIndex((c) => (seen += c) > share * total);
  };
  const [low, high] = [at(0.05), at(0.95)];
  return `from ${low} to ${high === LONGEST ? `${high} or more` : high}`;
}
