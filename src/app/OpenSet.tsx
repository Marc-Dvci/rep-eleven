import { useState } from "react";
import type { Chance } from "../core/chance";
import type { Stop } from "../core/lifts";
import { nextNote, openNote, trueWeight, type Answer, type Found, type Opened } from "../core/open";
import { pin, rewrite, unpin } from "../hevy/client";
import { day, plain, step, weight, workouts, type Unit } from "./words";

type State = { at: "idle" | "preview" | "saving" | "done" } | { at: "failed" };
const FAILED = "Hevy didn't save it. Nothing has changed there.";

interface ProposalProps {
  stop: Stop;
  unit: Unit;
  connected: boolean;
  onSaved: () => Promise<void>;
  /** Proposes another lift instead, when there is one. */
  onOther?: () => void;
}

/** One lift whose last set should have no number to stop at, and the note that says so in Hevy. */
export function Proposal({ stop, unit, connected, onSaved, onOther }: ProposalProps) {
  const [state, setState] = useState<State>({ at: "idle" });
  const save = async () => {
    setState({ at: "saving" });
    try {
      await pin(stop.template, openNote(stop.reps));
      setState({ at: "done" });
      await onSaved();
    } catch {
      setState({ at: "failed" });
    }
  };
  const climbed = stop.to > stop.from * 1.01;
  return (
    <section className="next" aria-labelledby="next-title">
      <p className="when">Your next open set</p>
      <h2 id="next-title">
        Next time, don't stop at {stop.reps} on {plain(stop.title)}
      </h2>
      <p>
        It hasn't gone past {stop.reps} for {workouts(stop.held)} in a row, since {day(stop.since)}
        {climbed ? `, while the weight went from ${weight(stop.from, unit)} to ${weight(stop.to, unit)}.` : "."} Keep
        going on your last set, just once, to see how many more you have.
      </p>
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
  /** The latest workout with the lift since the note, when it ended before the old stop. */
  short?: Answer;
  onSaved: () => Promise<void>;
}
/** An open set pinned in Hevy, before the workout that answers it. */
export function Waiting({ open, title, short, onSaved }: WaitingProps) {
  const [failed, setFailed] = useState(false);
  const remove = () => unpin(open.note.id).then(onSaved, () => setFailed(true));
  return (
    <section className="next" aria-label={`Open set on ${title}`}>
      <h2>{plain(title)} has an open set waiting</h2>
      <p>
        {short
          ? `On ${day(short.start)} it ended at ${short.got}, before your usual ${open.reps}. That was a hard day and no answer, so the note stays on for the next one.`
          : `The note is on the exercise in Hevy since ${day(open.since)}. The answer appears here after your next workout with it.`}
      </p>
      <button className="soft" onClick={() => void remove()}>
        Take the note off
      </button>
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
}
/** The reps that were left, and the weight that uses them. */
export function Answered({ open, answer, title, unit, equipment, connected, onSaved }: AnsweredProps) {
  const [state, setState] = useState<State>({ at: "idle" });
  const { reps } = open;
  const left = answer.got - reps;
  const next = trueWeight(answer.kg, answer.got, reps, step(unit, equipment));
  const heavier = next > answer.kg * 1.001;
  const note = nextNote(reps, weight(next, unit), answer.got, weight(answer.kg, unit));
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
        {left > 0
          ? `${plain(title)}: you kept stopping at ${reps}. You had ${answer.got}.`
          : `${plain(title)}: ${answer.got} was all there was.`}
      </h2>
      <p>
        {left > 0
          ? `On ${day(answer.start)}, your open set went ${left} ${left === 1 ? "rep" : "reps"} past the usual stop at ${weight(answer.kg, unit)}.`
          : `Your open set of ${day(answer.start)} ended at ${answer.got} with ${weight(answer.kg, unit)}, so your usual stop was the limit that day.`}{" "}
        {heavier && (
          <>
            For a {reps} that really ends at {reps}, load <b>{weight(next, unit)}</b>.
          </>
        )}
      </p>
      {state.at === "failed" && <p role="alert">{FAILED}</p>}
      {connected && state.at !== "done" && (
        <div className="actions">
          {heavier && (
            <button className="main" disabled={state.at === "saving"} onClick={() => run(rewrite(open.note.id, note))}>
              Pin {weight(next, unit)} in Hevy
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
