import { workingSets, type Session } from "./log";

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

/** The first workout started after the note, with that lift: its longest working set is the answer. */
export function answer(open: Opened, sessions: Session[]): Answer | undefined {
  const [session] = sessions
    .filter((s) => s.start > open.since && s.lifts.some((l) => l.template === open.template))
    .sort((a, b) => a.start - b.start);
  const lift = session?.lifts.find((l) => l.template === open.template);
  if (!session || !lift) return undefined;
  const [best] = workingSets(lift).sort((a, b) => b.reps - a.reps || b.kg - a.kg);
  return best && { got: best.reps, kg: best.kg, start: session.start };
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
