import { useEffect, useRef, useState } from "react";
import { LONGEST, type Counts } from "../core/stacks";
import { sets } from "./words";

export interface OpenedSet {
  reps: number;
  label: string;
}
interface Props {
  counts: Counts;
  habit: number | undefined;
  chosen?: number;
  onChoose?: (reps: number | undefined) => void;
  /** Open sets that have their answer: one orange plate each. */
  opened?: OpenedSet[];
  tall?: boolean;
  /** The line under the stacks, given the number of sets in one plate. */
  note?: (plate: number) => string;
}

/** Sets in one plate, so that the tallest stack stays a stack and not a wall. */
const PLATE = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500];
export const plateSize = (tallest: number, most: number): number =>
  PLATE.find((n) => tallest / n <= most) ?? Math.ceil(tallest / most);

/** A weight stack for every number of reps: two rods, and a plate for each few sets that ended there. */
export function Stacks({ counts, habit, chosen, onChoose, opened = [], tall = true, note }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([e]) => e && setWidth(Math.round(e.contentRect.width)));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const narrow = width > 0 && width < 640;
  const centre = habit ?? 10;
  const first = narrow ? Math.max(1, Math.min(centre - 5, LONGEST - 11)) : 1;
  const last = narrow ? Math.min(LONGEST, first + 10) : LONGEST;
  const columns = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const tallest = Math.max(1, ...columns.map((n) => counts[n] ?? 0));
  const room = tall ? (narrow ? 230 : 262) : 150;
  const pitch = tall ? 9 : 7;
  const per = plateSize(tallest, Math.floor((room - 34) / pitch));
  const cell = width / columns.length;
  const wide = Math.min(cell * 0.78, 46);
  const base = room;

  return (
    <div className="stacks" ref={box}>
      {width > 0 && (
        <svg width={width} height={base + 52} role="group" aria-label="Sets by number of reps">
          <rect className="floor" x="0" y={base} width={width} height="5" rx="2.5" />
          {columns.map((n, i) => {
            const x = cell * (i + 0.5);
            const c = counts[n] ?? 0;
            const h = (c / per) * pitch;
            const full = Math.floor(c / per);
            const rest = h - full * pitch;
            const marks = opened.filter((o) => Math.min(LONGEST, o.reps) === n);
            const topOf = base - h - marks.length * pitch;
            const isKey = n === habit || (habit !== undefined && n === habit + 1);
            const name = `${n === LONGEST ? `${n} reps or more` : `${n} reps`}: ${sets(c)}`;
            return (
              <g key={n} className={`column${isKey ? " key" : ""}${chosen === n ? " chosen" : ""}`}>
                <rect className="rod" x={x - wide * 0.24 - 1.5} y="14" width="3" height={base - 14} rx="1.5" />
                <rect className="rod" x={x + wide * 0.24 - 1.5} y="14" width="3" height={base - 14} rx="1.5" />
                <g className="plates" style={{ animationDelay: `${i * 22}ms` }}>
                  {Array.from({ length: full }, (_, k) => (
                    <rect
                      key={k}
                      className="plate"
                      x={x - wide / 2}
                      y={base - (k + 1) * pitch}
                      width={wide}
                      height={pitch - 1.25}
                      rx="1.5"
                    />
                  ))}
                  {c > 0 && rest > 0.3 && (
                    <rect
                      className="plate"
                      x={x - wide / 2}
                      y={base - h}
                      width={wide}
                      height={Math.max(1.25, rest - (rest > 2.5 ? 1.25 : 0))}
                      rx="1"
                    />
                  )}
                  {marks.map((_, k) => (
                    <rect
                      key={k}
                      className="plate open"
                      x={x - wide / 2}
                      y={base - h - (k + 1) * pitch}
                      width={wide}
                      height={pitch - 1.25}
                      rx="1.5"
                    />
                  ))}
                </g>
                {(c > 0 || isKey) && (
                  <text aria-hidden="true" className="count" x={x} y={topOf - 7}>
                    {c.toLocaleString("en-GB")}
                  </text>
                )}
                {marks[0] && (
                  <text aria-hidden="true" className="open-label" x={Math.min(x, width - 30)} y={topOf - 25}>
                    {marks[0].label}
                  </text>
                )}
                <text aria-hidden="true" className="reps" x={x} y={base + 36}>
                  {n === LONGEST ? `${n}+` : n}
                </text>
                {onChoose && (
                  <rect
                    className="hit"
                    x={x - cell / 2}
                    y="0"
                    width={cell}
                    height={base + 50}
                    role="button"
                    tabIndex={0}
                    aria-pressed={chosen === n}
                    aria-label={name}
                    onClick={() => onChoose(chosen === n ? undefined : n)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      onChoose(chosen === n ? undefined : n);
                    }}
                  />
                )}
              </g>
            );
          })}
        </svg>
      )}
      {note && <figcaption>{width > 0 ? note(per) : ""}</figcaption>}
    </div>
  );
}

/** A small stack for a row of the list: reps from five below the stop to five above. */
export function MiniStacks({ counts, stop }: { counts: Counts; stop: number }) {
  const first = Math.max(1, Math.min(stop - 5, LONGEST - 10));
  const list = Array.from({ length: 11 }, (_, i) => counts[first + i] ?? 0);
  const most = Math.max(1, ...list);
  return (
    <svg className="mini" viewBox="0 0 99 26" aria-hidden="true">
      {list.map((c, i) => (
        <rect key={i} x={i * 9 + 1} y={24 - (22 * c) / most} width="7" height={Math.max(c ? 1 : 0, (22 * c) / most)} />
      ))}
      <rect className="floor" x="0" y="24.5" width="99" height="1" />
    </svg>
  );
}
