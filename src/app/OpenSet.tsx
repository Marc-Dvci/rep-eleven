import { useState } from "react";
import type { Chance } from "../core/chance";
import { firm, HELD, type Stop } from "../core/lifts";
import { assisted } from "../core/log";
import { nextFor, nextNote, openNote, type Answer, type Found, type Opened } from "../core/open";
import { pin, rewrite, unpin } from "../hevy/client";
import { day, left, load, plain, sets, step, weight, workouts, type Unit } from "./words";

type State = { at: "idle" | "preview" | "saving" | "done" } | { at: "failed" };
const FAILED = "Hevy didn't save it. Nothing has changed there.";

/** Reps past the stop that an open set may give, to show beforehand what they would mean. */
const PAST = [2, 5, 8];
/** The decision behind each answer, before there is one: the same rule as in `Answered`. */
function Means({ stop, unit, equipment }: { stop: Stop; unit: Unit; equipment: string | undefined }) {
  const help = assisted(stop.title);
  const plate = step(unit, equipment, stop.to);
  return (
    <dl className="means" aria-label="What each answer would mean">
      {PAST.map((more) => {
        const got = stop.reps + more;
        const { how, kg } = nextFor(stop.title, stop.to, got, stop.reps, plate);
        return (
          <div key={more}>
            <dt>If you get {got}</dt>
            <dd>
              {how === "stay"
                ? `stay at ${weight(kg, unit)}`
                : how === "harder"
                  ? `hold ${weight(kg, unit)}`
                  : how === "help"
                    ? `take ${load(kg, unit, help)}`
                    : `load ${weight(kg, unit)}`}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

interface ProposalProps {
  stop: Stop;
  unit: Unit;
  equipment: string | undefined;
  /** The note is in Hevy. */
  onPinned: () => void;
  connected: boolean;
  onSaved: () => Promise<void>;
  /** Proposes another lift instead, when there is one. */
  onOther?: () => void;
  /** Reps left in these sets, by the lifter's own RPE. */
  said?: number;
}

/** Why this lift, and how sure the log is of its stop. */
function why(stop: Stop, unit: Unit): string {
  const help = assisted(stop.title);
  const climbed = (help ? stop.to < stop.from * 0.99 : stop.to > stop.from * 1.01)
    ? `, while the ${help ? "help" : "weight"} went from ${weight(stop.from, unit)} to ${weight(stop.to, unit)}.`
    : ".";
  const past = `It hasn't gone past ${stop.reps} for ${workouts(stop.held)} in a row, since ${day(stop.since)}`;
  if (firm(stop)) return past + climbed;
  if (stop.held >= HELD) return `${past}. Of its last ${sets(stop.sets)}, ${stop.exact} ended exactly there.`;
  const latest = stop.held === 1 ? "Its latest workout" : `Its latest ${workouts(stop.held)}`;
  return `${latest} stopped at ${stop.reps}. That may be a plan or your limit, and one set tells them apart.`;
}

/** One lift whose last set should have no number to stop at, and the note that says so in Hevy. */
export function Proposal({ stop, unit, equipment, connected, onPinned, onSaved, onOther, said }: ProposalProps) {
  const [state, setState] = useState<State>({ at: "idle" });
  const save = async () => {
    setState({ at: "saving" });
    try {
      await pin(stop.template, openNote(stop.reps));
      setState({ at: "done" });
      onPinned();
      await onSaved();
    } catch {
      setState({ at: "failed" });
    }
  };
  return (
    <section className="next" aria-labelledby="next-title">
      <p className="when">Your next open set</p>
      <h2 id="next-title">
        Next time, don't stop at {stop.reps} on {plain(stop.title)}
      </h2>
      <p>
        {why(stop, unit)}{" "}
        {said !== undefined && `You rated these sets RPE ${10 - said}: ${left(said)} left, by your own count. `}
        Keep going on your last set, just once, to see how many {said === undefined ? "more you have" : "there are"}.
      </p>
      <Means stop={stop} unit={unit} equipment={equipment} />
      {state.at === "idle" && (
        <div className="actions">
          {connected ? (
            <button className="main" onClick={() => setState({ at: "preview" })}>
              Open a set
            </button>
          ) : (
            <a className="main" href="/auth/login">
              Connect Hevy to see yours
            </a>
          )}
          {onOther && (
            <button className="soft" onClick={onOther}>
              Suggest another lift
            </button>
          )}
        </div>
      )}
      {connected && state.at === "idle" && <p className="asks">The answer comes here after that workout.</p>}
      {!connected && (
        <p className="asks">
          Rep Eleven reads your workouts, and pins a note only when you press Pin. Your log stays in this browser. Hevy
          files notes under exercises, so its own screen asks for “Read your exercises and create custom ones”. Rep
          Eleven creates none.
        </p>
      )}
      {(state.at === "preview" || state.at === "saving") && (
        <div className="preview">
          <p>Hevy will show this on {stop.title} while you train:</p>
          <blockquote>{openNote(stop.reps)}</blockquote>
          <button className="main" disabled={state.at === "saving"} onClick={() => void save()}>
            {state.at === "saving" ? "Pinning…" : "Pin it in Hevy"}
          </button>
          <button className="soft" onClick={() => setState({ at: "idle" })}>
            Cancel
          </button>
        </div>
      )}
      {state.at === "done" && <p role="status">Pinned in Hevy. Come back after your next workout with it.</p>}
      {state.at === "failed" && (
        <p role="alert">
          {FAILED}{" "}
          <button className="link" onClick={() => setState({ at: "idle" })}>
            Back
          </button>
        </p>
      )}
    </section>
  );
}

interface NothingProps {
  /** The barbell lift, or another one that shouldn't go on alone, that keeps a stop. */
  held?: Stop;
  /** The lift that could be opened after the fewest workouts. */
  soon?: { title: string; missing: number };
  /** A lift that could be opened, if its sets didn't go to the limit already. */
  spent?: Stop;
  /** There are lifts that could be opened, and their sets end at different numbers already. */
  varies: boolean;
}
/** What to do next when no lift of the log can be opened today. */
export function Nothing({ held, soon, spent, varies }: NothingProps) {
  if (spent)
    return (
      <section className="next" aria-labelledby="next-title">
        <p className="when">Your next step</p>
        <h2 id="next-title">No set to open: yours already go to the limit</h2>
        <p>
          In most of the latest workouts with {plain(spent.title)}, you marked a set as failure or RPE 9.5 and up. So{" "}
          {spent.reps} is what you have at that weight, and not a habit. When a set goes past {spent.reps}, load a
          little more the next time.
        </p>
      </section>
    );
  if (varies)
    return (
      <section className="next" aria-labelledby="next-title">
        <p className="when">Your next step</p>
        <h2 id="next-title">No set to open: yours already end at different numbers</h2>
        <p>
          That is how sets look when the muscle ends them, so there is no habit to test. The next step is weight: when a
          first set goes past its usual number, load a little more the next time.
        </p>
      </section>
    );
  return (
    <section className="next" aria-labelledby="next-title">
      <p className="when">Your next open set</p>
      <h2 id="next-title">
        {soon
          ? `${soon.missing === 1 ? "One more workout" : `${soon.missing === 2 ? "Two" : "Three"} workouts`} with ${plain(soon.title)}, and it can be opened`
          : "Put a machine or a cable lift in your next three workouts"}
      </h2>
      <p>
        {held &&
          `${plain(held.title)} keeps stopping at ${held.reps}, but that isn't a lift to take past its stop alone. `}
        An open set needs a lift you can put down at any rep, done three times in eight weeks.
        {!soon && " A curl or a raise with dumbbells works too."}
      </p>
    </section>
  );
}

/** A set that went past its stop without being asked to: the lifter's own first answer, before any open set. */
export function ByChance({ chance, unit }: { chance: Chance; unit: Unit }) {
  const { reps, got } = chance;
  return (
    <section className="answer" aria-labelledby="chance-title">
      <p className="when">A set that went on by chance</p>
      <h2 id="chance-title">
        {plain(chance.title)}: four workouts stopped at {reps}. Then you did {got}.
      </h2>
      <p>
        That was on {day(chance.start)}, with {weight(chance.kg, unit)}. The four workouts before{" "}
        {chance.same ? "had the same weight" : "never had more weight"}, and all ended at {reps}.
        {chance.back && ` In the next one, you were back at ${reps}.`} This one happened by chance. An open set does it
        on purpose.
      </p>
    </section>
  );
}

interface WaitingProps {
  open: Opened;
  title: string;
  /** It has just been pinned on this page. */
  fresh: boolean;
  /** Opens a set on another lift as well, when there is one. */
  onMore?: () => void;
  /** The latest workout with the lift since the note, when it gave no answer. */
  short?: Answer;
  onSaved: () => Promise<void>;
}
/** An open set pinned in Hevy, before the workout that answers it. */
export function Waiting({ open, title, short, fresh, onMore, onSaved }: WaitingProps) {
  const [failed, setFailed] = useState(false);
  const remove = () => unpin(open.note.id).then(onSaved, () => setFailed(true));
  return (
    <section className="next" aria-label={`Open set on ${title}`}>
      {fresh && (
        <p className="when" role="status">
          Pinned in Hevy
        </p>
      )}
      <h2>{plain(title)} has an open set waiting</h2>
      <p>
        {fresh
          ? "Hevy shows the note when you get to this exercise. Log the reps you got, then come back: the answer will be here."
          : short
            ? short.got === open.reps
              ? `On ${day(short.start)} it ended at ${open.reps} again. That was either your limit or the old habit, and only you know which. The note stays on for the next one, unless you take it off.`
              : `On ${day(short.start)} it ended at ${short.got}, before your usual ${open.reps}. That was a hard day and no answer, so the note stays on for the next one.`
            : `The note is on the exercise in Hevy since ${day(open.since)}. The answer appears here after your next workout with it.`}
      </p>
      <div className="actions">
        {fresh && (
          <a className="main" href="https://hevy.com/routines" target="_blank" rel="noreferrer">
            Open Hevy
          </a>
        )}
        <button className="soft" onClick={() => void remove()}>
          Take the note off
        </button>
        {onMore && (
          <button className="soft" onClick={onMore}>
            Open another lift too
          </button>
        )}
      </div>
      {failed && <p role="alert">{FAILED}</p>}
    </section>
  );
}

interface PinnedProps {
  list: Found[];
  title: (template: string) => string;
  onSaved: () => Promise<void>;
}
/** The weights that earlier open sets gave, as long as their notes are in Hevy. */
export function Pinned({ list, title, onSaved }: PinnedProps) {
  const [failed, setFailed] = useState(false);
  const remove = (id: string) => unpin(id).then(onSaved, () => setFailed(true));
  return (
    <section className="pinned" aria-labelledby="pinned-title">
      <h2 id="pinned-title">What open sets have given</h2>
      <ul>
        {list.map((f) => (
          <li key={f.note.id}>
            <span>
              <b>{plain(title(f.template))}</b> gave {f.got} instead of {f.reps} at {f.at}. Hevy now shows{" "}
              <b>
                {f.weight} for {f.reps}
              </b>
              .
            </span>
            <button className="soft" onClick={() => void remove(f.note.id)}>
              Take the note off
            </button>
          </li>
        ))}
      </ul>
      {failed && <p role="alert">{FAILED}</p>}
    </section>
  );
}

interface AnsweredProps {
  open: Opened;
  answer: Answer;
  title: string;
  unit: Unit;
  equipment: string | undefined;
  connected: boolean;
  onSaved: () => Promise<void>;
  /** Reps left at the old stop, by the lifter's own RPE. */
  said?: number;
}
/** The reps that were left, and the weight that uses them. */
export function Answered({ open, answer, title, unit, equipment, connected, onSaved, said }: AnsweredProps) {
  const [state, setState] = useState<State>({ at: "idle" });
  const { reps } = open;
  const more = answer.got - reps;
  const help = assisted(title);
  const plate = step(unit, equipment, answer.kg);
  const next = nextFor(title, answer.kg, answer.got, reps, plate);
  const change = next.how !== "stay";
  const what = next.how === "harder" ? "a harder version" : load(next.kg, unit, help);
  const note = nextNote(reps, what, answer.got, load(answer.kg, unit, help));
  const run = (work: Promise<unknown>) => {
    setState({ at: "saving" });
    work.then(onSaved).then(
      () => setState({ at: "done" }),
      () => setState({ at: "failed" }),
    );
  };
  return (
    <section className="answer" aria-labelledby={`answer-${open.note.id}`}>
      <p className="when">Your last open set</p>
      <h2 id={`answer-${open.note.id}`}>
        {plain(title)}: you kept stopping at {reps}. You had {answer.got}.
      </h2>
      <p>
        On {day(answer.start)}, your open set went {more} {more === 1 ? "rep" : "reps"} past the usual stop at{" "}
        {load(answer.kg, unit, help)}.{" "}
        {said !== undefined && Math.abs(said - more) >= 1 && `By your own RPE, you had counted on ${left(said)}. `}
        {next.how === "load" && (
          <>
            For a {reps} that really ends at {reps}, load <b>{what}</b>.
          </>
        )}
        {next.how === "help" && (
          <>
            For a {reps} that really ends at {reps}, take less help:{" "}
            <b>{next.kg > 0 ? weight(next.kg, unit) : "none"}</b> next time, and a little less again while you still go
            past {reps}.
          </>
        )}
        {next.how === "harder" && (
          <>
            For a {reps} that really ends at {reps}, make it harder: hold <b>{weight(next.kg, unit)}</b>, or pick a
            harder version.
          </>
        )}
        {next.how === "stay" &&
          (more === 1
            ? `One rep is close to your limit, so ${weight(answer.kg, unit)} is the right weight for ${reps}.`
            : `The next weight up would be too big a step for ${reps}. Stay at ${weight(answer.kg, unit)}, and make ${answer.got} your new number.`)}
      </p>
      {state.at === "failed" && <p role="alert">{FAILED}</p>}
      {connected && state.at !== "done" && (
        <div className="actions">
          {change && (
            <button className="main" disabled={state.at === "saving"} onClick={() => run(rewrite(open.note.id, note))}>
              Pin {what} in Hevy
            </button>
          )}
          <button className="soft" disabled={state.at === "saving"} onClick={() => run(unpin(open.note.id))}>
            Take the note off
          </button>
        </div>
      )}
    </section>
  );
}
