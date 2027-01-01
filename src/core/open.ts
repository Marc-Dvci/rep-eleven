import { assisted, workingSets, type Session } from "./log";

/** A note pinned to an exercise, as Hevy returns it. */
export interface PinnedNote {
  id: string;
  exercise_template_id: string;
  content: string;
  created_at: string;
}

const OPEN = "Open set (Rep Eleven): ";
const NEXT = "True set (Rep Eleven): ";

/** What Hevy shows on the exercise during the next workout. The number is read back from it later. */
export const openNote = (reps: number): string =>
  `${OPEN}on your last set, don't stop at ${reps}. Keep going while the reps stay clean, stop when the next one wouldn't go up, and log what you got.`;

export const nextNote = (reps: number, weight: string, got: number, at: string): string =>
  `${NEXT}${weight} for ${reps}. You did ${got} at ${at}.`.replaceAll("\u00a0", " ");

export interface Opened {
  note: PinnedNote;
  template: string;
  /** Where the sets used to stop. */
  reps: number;
  since: number;
}

export const isOurs = (note: PinnedNote): boolean => note.content.startsWith(OPEN) || note.content.startsWith(NEXT);

/** The open sets still waiting in Hevy, read from their notes, so that any device finds them. */
export function waiting(notes: PinnedNote[]): Opened[] {
  return notes.flatMap((note) => {
    const reps = note.content.startsWith(OPEN) && Number(/stop at (\d+)/.exec(note.content)?.[1]);
    return reps ? [{ note, template: note.exercise_template_id, reps, since: Date.parse(note.created_at) }] : [];
  });
}

export interface Found {
  note: PinnedNote;
  template: string;
  /** The weight as the note gives it, for this number of reps. */
  weight: string;
  reps: number;
  /** What the open set gave, and at which weight. */
  got: number;
  at: string;
}

/** The weights that open sets have already given, read from their notes. */
export function found(notes: PinnedNote[]): Found[] {
  return notes.flatMap((note) => {
    const m = note.content.startsWith(NEXT)
      ? /: (.+) for (\d+)\. You did (\d+) at (.+)\.$/.exec(note.content)
      : undefined;
    const [, weight, reps, got, at] = m ?? [];
    return weight && at
      ? [{ note, template: note.exercise_template_id, weight, reps: Number(reps), got: Number(got), at }]
      : [];
  });
}

export interface Answer {
  /** Reps of the open set. */
  got: number;
  kg: number;
  start: number;
}

/**
 * The set the note asked for: the last working set of a workout, or one before it that went further with no less weight. The first
 * workout after the note that goes past the old stop gives the answer. One that ends at it may be the limit or the old habit, and one that
 * ends before it was a hard day: neither says anything.
 */
export function answer(open: Opened, sessions: Session[]): Answer | undefined {
  return tries(open, sessions).find((t) => t.got > open.reps);
}

/** What the open set gave in each workout since the note, the first one first. */
export function tries(open: Opened, sessions: Session[]): Answer[] {
  return sessions
    .filter((s) => s.start > open.since)
    .sort((a, b) => a.start - b.start)
    .flatMap((s) => {
      const work = s.lifts.filter((l) => l.template === open.template).flatMap(workingSets);
      const last = work.at(-1);
      if (!last) return [];
      const help = s.lifts.some((l) => l.template === open.template && assisted(l.title));
      const asHard = work.filter((w) => (help ? w.kg <= last.kg : w.kg >= last.kg));
      const [best] = asHard.sort((a, b) => b.reps - a.reps || (help ? a.kg - b.kg : b.kg - a.kg));
      return best ? [{ got: best.reps, kg: best.kg, start: s.start }] : [];
    });
}

/** Beyond this, one long set says little about a heavy one, so the weight goes up in steps. */
const MOST = 1.2;

/**
 * The weight that should end at `reps`, from a longer set at `kg` (Epley: each rep is worth a thirtieth of the weight), rounded down to a
 * weight that exists on the rack. Never lighter than today.
 */
export function trueWeight(kg: number, got: number, reps: number, step: number): number {
  if (kg <= 0 || got <= reps) return kg;
  const worth = Math.min((kg * (1 + got / 30)) / (1 + reps / 30), kg * MOST);
  return Math.max(kg, Math.floor(worth / step + 1e-9) * step);
}

/** What to do with the answer: more weight, less help, a harder version of a lift without weight, or the same weight. */
export interface Next {
  how: "load" | "help" | "harder" | "stay";
  kg: number;
}
/** Lifts where the body is most of the load, so that a formula on the added weight alone falls short. */
const WITH_BODY = /\(weighted|weighted (pull|chin|dip|push)|(pull|chin|push|muscle)[ -]?ups?\b|\bdips?\b/i;
export function nextFor(title: string, kg: number, got: number, reps: number, step: number): Next {
  const plates = Math.floor(kg / step + 1e-9);
  if (got <= reps) return { how: "stay", kg };
  if (kg <= 0) return { how: "harder", kg: step };
  if (assisted(title)) return { how: "help", kg: Math.max(0, plates - 1) * step };
  const next = trueWeight(kg, got, reps, step);
  if (next > kg * 1.001) return { how: "load", kg: next };
  const body = WITH_BODY.test(title) && !/machine/i.test(title);
  return body && got - reps > 1 ? { how: "load", kg: (plates + 1) * step } : { how: "stay", kg };
}
