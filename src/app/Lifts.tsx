import type { Session } from "../core/log";
import { canOpen, type Stop } from "../core/lifts";
import { allSets, count, habit } from "../core/stacks";
import { MiniStacks, Stacks } from "./Stacks";
import { day, heldFor, weight, type Unit } from "./words";

interface Props {
  stops: Stop[];
  sessions: Session[];
  equipment: Record<string, string>;
  unit: Unit;
  open?: string;
  onOpen: (template: string | undefined) => void;
  /** The lift proposed above, and how to propose another one. */
  proposed?: string;
  onPropose: (template: string) => void;
}

/** Every current lift with the rep count it stops at, longest-held first. */
export function Lifts({ stops, sessions, equipment, unit, open, onOpen, proposed, onPropose }: Props) {
  return (
    <section aria-labelledby="lifts-title">
      <h2 id="lifts-title">Where each lift stops</h2>
      <div className="lifts-head" aria-hidden="true">
        <span>Lift</span>
        <span>Stops at</span>
        <span>Never past it for</span>
        <span>Weight now</span>
        <span>Its sets</span>
      </div>
      {stops.map((s) => {
        const isOpen = open === s.template;
        const counts = count(allSets(sessions, s.template));
        return (
          <div key={s.template} className="lift">
            <button className="lift-row" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? undefined : s.template)}>
              <span>{s.title}</span>
              <span className="brief" aria-hidden="true">
                {s.held === 0 ? `went past ${s.reps} last time` : `never past ${s.reps} for ${heldFor(s.held)}`}
              </span>
              <span>{s.reps}</span>
              <span>{heldFor(s.held)}</span>
              <span>{s.to > 0 ? weight(s.to, unit) : "body weight"}</span>
              <MiniStacks counts={counts} stop={s.reps} />
              <svg className="arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
            {isOpen && (
              <div className="detail">
                <Stacks counts={counts} habit={habit(counts, 6)} tall={false} />
                <p>
                  {s.held > 1
                    ? `The last ${s.held} workouts with it, since ${day(s.since)}, never went past ${s.reps}.`
                    : `It went past ${s.reps} in ${s.held === 0 ? "the latest workout" : "the workout before the latest"}.`}
                  {s.from > 0 &&
                    s.to > s.from * 1.01 &&
                    ` The weight went from ${weight(s.from, unit)} to ${weight(s.to, unit)}.`}
                </p>
                {canOpen(s.title, equipment[s.template]) ? (
                  proposed !== s.template && (
                    <button className="soft" onClick={() => onPropose(s.template)}>
                      Open a set on this one instead
                    </button>
                  )
                ) : (
                  <p className="quiet">
                    Open sets are for machines, cables and dumbbells, where you can let go at any rep.
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
