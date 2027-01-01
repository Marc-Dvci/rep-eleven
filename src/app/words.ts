import { FEWEST, lean, LONGEST, others, type Counts } from "../core/stacks";

export const KG_PER_LB = 0.45359237;
export type Unit = "kg" | "lbs";
export function weight(kg: number, unit: Unit): string {
  const n = unit === "kg" ? kg : kg / KG_PER_LB;
  // The space keeps the number and its unit on one line.
  return `${Number(n.toFixed(n % 1 > 0.04 && n % 1 < 0.96 ? 1 : 0))}\u00a0${unit === "kg" ? "kg" : "lb"}`;
}
/** The smallest jump on the rack, in kilograms: 5 lb or 2.5 kg. Dumbbells go by 1 kg up to ten, then by 2, or by 2.5 if the lifter's own do. */
export function step(unit: Unit, equipment: string | undefined, kg = 0): number {
  if (unit === "lbs") return 5 * KG_PER_LB;
  if (equipment !== "dumbbell") return 2.5;
  return kg < 10 ? 1 : kg % 2 !== 0 && kg % 2.5 === 0 ? 2.5 : 2;
}
/** A weight on the bar, or the body alone. */
export const load = (kg: number, unit: Unit, help = false): string =>
  kg <= 0 ? (help ? "no help" : "body weight") : `${weight(kg, unit)}${help ? " of help" : ""}`;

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

/** With fewer sets, no number can stand out, so nothing is said about the lifter. */
const tooFew = (counts: Counts): boolean => Math.max(0, ...counts.slice(5)) < FEWEST;

/** The one thing to say first. */
export function headline(counts: Counts, habit: number | undefined): string {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return "No sets yet. Your first stack starts with your next workout.";
  if (habit === undefined && tooFew(counts)) return `${sets(total)} so far. Too few to show where you stop.`;
  const leans = lean(counts);
  if (leans !== undefined) return `Your sets lean towards ${leans}, without stopping there.`;
  if (habit === undefined) return "Your sets don't pile up at one number.";
  const next = counts[habit + 1] ?? 0;
  const passed =
    next === 0 ? `You never did ${habit + 1}.` : `You did ${habit + 1} on ${next.toLocaleString("en-GB")}.`;
  return `You stopped at ${habit} on ${sets(counts[habit] ?? 0)}. ${passed}`;
}

/**
 * How all-out sets end in the logs people have published, for the median person (data/published.json): three 8s for two 9s, five 10s for two 11s,
 * and three 12s for one 13. So this is the share that goes one rep further, among the sets that end at either number.
 */
const GO_ON: Record<number, number> = { 8: 2 / 5, 10: 2 / 7, 12: 1 / 4 };
/** A count in two figures, because it is an estimate. */
const roughly = (n: number): string => {
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1);
  return (Math.round(n / unit) * unit).toLocaleString("en-GB");
};

/** These words lead to the figures behind the sentence. */
export const LINK = "published logs";

const list = (all: number[]): string =>
  all.length < 2
    ? `${all[0]}s`
    : `${all
        .slice(0, -1)
        .map((n) => `${n}s`)
        .join(", ")} and ${all.at(-1)}s`;

/** What the stack means, next to what all-out sets look like. */
export function meaning(counts: Counts, habit: number | undefined, said?: number): string {
  if (habit === undefined && tooFew(counts))
    return `A habit shows once ${FEWEST} sets have ended at the same number. Until then, here is what you have.`;
  const leans = lean(counts);
  if (leans !== undefined)
    return `${sets(counts[leans] ?? 0)} ended at ${leans}, and many others just before or after it. A habit would leave those places almost empty.`;
  if (habit === undefined) {
    const small = others(counts, undefined).slice(0, 3);
    const part = small.length > 0 ? ` Only your ${list(small)} stand out, and they are a small part of your log.` : "";
    return `All-out sets look like that: they end wherever the muscle gives out.${part}`;
  }
  if (habit === 5)
    return "Sets of five usually follow a programme, so they say little about you. The list below shows where each of your lifts stops.";
  const next = counts[habit + 1] ?? 0;
  const would = ((counts[habit] ?? 0) + next) * (GO_ON[habit] ?? 0);
  const why =
    next < would / 2
      ? `If your muscles had ended these sets, about ${roughly(would)} would have stopped at ${habit + 1}, judging by all-out sets in ${LINK}. So something else ended most of them: the plan, or a box ticked with last time's number.`
      : `When a set goes all out, it ends wherever the muscle gives out. So your ${habit}s look planned, or ticked with last time's number.`;
  return `${why} ${said === undefined ? "The log can't say how many reps you had left." : `By your own RPE, you had ${left(said)} left. An open set checks that.`}`;
}

const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
/** Reps left by the lifter's own count: RPE 7.5 is two or three. */
export const left = (n: number): string => {
  const [low, high] = [Math.floor(n), Math.ceil(n)];
  const rep = `${high === 1 ? "rep" : "reps"}`;
  if (high === 0) return "no rep";
  return low === high ? `${COUNT[low]} ${rep}` : low === 0 ? "a rep at most" : `${COUNT[low]} or ${COUNT[high]} ${rep}`;
};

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
