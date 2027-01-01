import type { Session } from "../core/log";
import { canOpen, settled, worthOpening, type Stop } from "../core/lifts";
import { assisted } from "../core/log";
import { allSets, count, habit } from "../core/stacks";
import { MiniStacks, Stacks } from "./Stacks";
import { day, heldFor, load, range, sets, weight, type Unit } from "./words";

interface Props {
  stops: Stop[];
  sessions: Session[];
  equipment: Record<string, string>;
  unit: Unit;
  open?: string;
  onOpen: (template: string | undefined) => void;
  /** The lift proposed above, and how to propose another one. */
  proposed?: string;
  /** Lifts that already have an open set, waiting or answered. */
  busy: Set<string>;
  onPropose: (template: string) => void;
}

/** Every current lift with the rep count it stops at, longest-held first. */
export function Lifts({ stops, sessions, equipment, unit, open, onOpen, proposed, busy, onPropose }: Props) {
  return (
    <section aria-labelledby="lifts-title">
      <h2 id="lifts-title">Where each lift stops</h2>
      <div className="lifts-head" aria-hidden="true">
        <span>Lift</span>
        <span>Stops at</span>
        <span>Never past it for</span>
        <span>Weight now</span>
        <span>Its sets, 1 to 20 reps</span>
      </div>
      {stops.map((s) => {
        const isOpen = open === s.template;
        const counts = count(allSets(sessions, s.template));
        const fixed = settled(s);
        return (
          <div key={s.template} className="lift">
            <button className="lift-row" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? undefined : s.template)}>
              <span>{s.title}</span>
              <span className="brief" aria-hidden="true">
                {!fixed
                  ? "no fixed stop"
                  : s.held === 0
                    ? `went past ${s.reps} last time`
                    : `never past ${s.reps} for ${heldFor(s.held)}`}
              </span>
              <span className={fixed ? undefined : "varies"}>{fixed ? s.reps : "varies"}</span>
              <span>{fixed && heldFor(s.held)}</span>
              <span>{load(s.to, unit, assisted(s.title))}</span>
              <MiniStacks counts={counts} />
              <svg className="arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 4.5 6 8l3.5-3.5" />
              </svg>
            </button>
            {isOpen && (
              <div className="detail">
                <Stacks counts={counts} habit={habit(counts, 6)} tall={false} />
                {fixed ? (
                  <p>
                    {s.held > 1
                      ? `The last ${s.held} workouts with it, since ${day(s.since)}, never went past ${s.reps}: ${s.exact.toLocaleString("en-GB")} of their ${sets(s.sets)} ended exactly there.`
                      : `It went past ${s.reps} in ${s.held === 0 ? "the latest workout" : "the workout before the latest"}.`}
                    {s.from > 0 &&
                      s.to > s.from * 1.01 &&
                      !assisted(s.title) &&
                      ` The weight went from ${weight(s.from, unit)} to ${weight(s.to, unit)}.`}
                  </p>
                ) : (
                  <p>Its sets end anywhere {range(counts)}, so there is no stop to go past.</p>
                )}
                {fixed &&
                  worthOpening(s, equipment[s.template]) &&
                  proposed !== s.template &&
                  !busy.has(s.template) && (
                    <button className="soft" onClick={() => onPropose(s.template)}>
                      Open a set on this one instead
                    </button>
                  )}
                {fixed && s.spent && (
                  <p className="quiet">
                    In most of its latest workouts you marked a set as failure or RPE 9.5 and up, so {s.reps} is your
                    limit there.
                  </p>
                )}
                {fixed && !s.spent && !canOpen(s.title, equipment[s.template]) && (
                  <p className="quiet">
                    Open sets are for lifts where you can let go at any rep: most machines, cables and light dumbbells.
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
