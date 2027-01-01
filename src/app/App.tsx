import { useMemo, useState } from "react";
import { byChance } from "../core/chance";
import { canOpen, firm, settled, soonest, stops, toOpen, type Stop } from "../core/lifts";
import { answer, found, tries, waiting } from "../core/open";
import { allSets, count, habit, LONGEST, ownProof, saidLeft } from "../core/stacks";
import { Lifts } from "./Lifts";
import { Answered, ByChance, Nothing, Pinned, Proposal, Waiting } from "./OpenSet";
import { Stacks } from "./Stacks";
import { useLog, type Log } from "./useLog";
import { headline, LINK, meaning, sets } from "./words";

const NOTICES: Record<string, string> = {
  declined: "Hevy wasn't connected, because access was declined. You can connect at any time.",
  failed: "Hevy didn't confirm the sign-in. Please try once more.",
  off: "This copy of Rep Eleven has no Hevy sign-in. The example log works in full.",
};
/** What happened on the way back from Hevy, read once and cleared from the address. */
function signInNotice(): string | undefined {
  const why = new URLSearchParams(location.search).get("sign-in");
  if (why) history.replaceState(null, "", location.pathname);
  return why ? NOTICES[why] : undefined;
}

export function App() {
  const { log, leave, readNotes, retry, showExample } = useLog();
  const [notice] = useState(signInNotice);
  const [now] = useState(() => Date.now());
  const [column, setColumn] = useState<number>();
  const [row, setRow] = useState<string>();
  const [picked, setPicked] = useState<string>();
  const [fresh, setFresh] = useState<string>();
  const [more, setMore] = useState(false);

  const { sessions, notes, equipment, unit } = log;
  const all = useMemo(() => allSets(sessions), [sessions]);
  const counts = useMemo(() => count(all), [all]);
  const stop = habit(counts);
  const proof = useMemo(() => (stop ? ownProof(all, stop) : undefined), [all, stop]);
  const list = useMemo(() => stops(sessions, now), [sessions, now]);
  const opened = useMemo(
    () => waiting(notes).map((open) => ({ open, answer: answer(open, sessions), short: tries(open, sessions).at(-1) })),
    [notes, sessions],
  );
  const titles = useMemo(
    () => new Map(sessions.flatMap((s) => s.lifts.map((l) => [l.template, l.title] as const)).reverse()),
    [sessions],
  );
  const given = useMemo(() => found(notes), [notes]);
  const tried = given.length > 0 || opened.some((o) => o.answer);
  const chance = useMemo(() => (tried ? undefined : byChance(sessions, now)), [tried, sessions, now]);
  const busy = new Set([...opened.map((o) => o.open.template), ...given.map((f) => f.template)]);
  // One open set at a time is enough, unless the lifter asks for another.
  const waits = opened.some((o) => !o.answer) && !more && !picked;
  const candidate =
    list.find((s) => s.template === picked && !busy.has(s.template)) ?? toOpen(list, (t) => equipment[t], busy);
  const proposal = waits ? undefined : candidate;
  const next = (from: Stop[], but = busy) => toOpen(from, (t) => equipment[t], but);
  const another =
    proposal && (next(list.slice(list.indexOf(proposal) + 1)) ?? next(list, new Set([...busy, proposal.template])));
  const said = (template: string, reps: number) => saidLeft(allSets(sessions, template), reps);
  const reads = log.progress !== undefined;
  const empty = all.length === 0;
  const title = (template: string) => titles.get(template) ?? "This exercise";

  return (
    <>
      <header>
        <a className="name" href="/">
          Rep Eleven
        </a>
        <Account log={log} pinned={opened.length + given.length} onLeave={(notes) => void leave(notes)} />
      </header>
      <main>
        {log.waiting ? (
          <p className="quiet">Opening your log…</p>
        ) : (
          <>
            <div className="top">
              {!log.mine && (
                <p className="when">Where your Hevy sets stop, and what was left in them. This is an example lifter.</p>
              )}
              <h1 aria-live="polite">
                {reads && empty
                  ? `Reading your history, ${Math.round((log.progress ?? 0) * 100)}%`
                  : headline(counts, stop)}
              </h1>
              {!empty && (
                <p className="lead">
                  {linked(meaning(counts, stop, stop && saidLeft(all, stop)))}
                  {stop && stop >= 8 && stop <= 12 && (
                    <>
                      {" "}
                      When 160 trained men took{" "}
                      <a href="https://pubmed.ncbi.nlm.nih.gov/29112055/">their usual bench press for 10</a> to the
                      limit, they averaged 16.
                    </>
                  )}
                </p>
              )}
            </div>
            {notice && !log.mine && <p role="alert">{notice}</p>}
            {empty && !reads && log.mine && !log.failed && (
              <button className="main start" onClick={showExample}>
                Open the example log
              </button>
            )}
            {log.slow && (
              <p role="status">
                Hevy lets a site read only so much at a time. The rest of your history follows by itself, within about
                five minutes.
              </p>
            )}
            {log.failed && (
              <p role="alert">
                Hevy stopped answering before the end of your history.{" "}
                <button className="link" onClick={retry}>
                  Try again
                </button>
              </p>
            )}
            {!empty && (
              <>
                <figure>
                  <Stacks
                    counts={counts}
                    habit={stop}
                    chosen={column}
                    onChoose={setColumn}
                    opened={[
                      ...opened.flatMap((o) => (o.answer ? [o.answer.got] : [])),
                      ...given.map((f) => f.got),
                    ].map((reps) => ({ reps, label: "open set" }))}
                    note={(plate, from, to) =>
                      column === undefined
                        ? `Every working set you logged, by its number of reps${from > 1 ? `, from ${from} to ${to}` : ""}. Each plate stands for ${sets(plate)}. ${reads ? `Still reading, ${Math.round((log.progress ?? 0) * 100)}%.` : `${tried ? "The orange one is an open set, which went on past its usual stop. " : ""}`}`
                        : made(sessions, column, title)
                    }
                  />
                  {column === undefined && !reads && (
                    <p className="hint">Choose a stack to see which lifts built it.</p>
                  )}
                </figure>
                {proof && stop && (
                  <p className="proof">
                    Your own log shows it too. In the {sets(proof.limit.sets)} you marked as failure or RPE 9.5 and up,{" "}
                    {proof.limit.at} ended at {stop} and {proof.limit.next} at {stop + 1}. In the others, it was{" "}
                    {proof.others.at} and {proof.others.next}.
                  </p>
                )}
                {!reads && (
                  <div className="sets">
                    {chance && <ByChance chance={chance} unit={unit} />}
                    {opened.map((o) =>
                      o.answer ? (
                        <Answered
                          key={o.open.note.id}
                          open={o.open}
                          answer={o.answer}
                          title={title(o.open.template)}
                          unit={unit}
                          equipment={equipment[o.open.template]}
                          connected={log.mine}
                          onSaved={readNotes}
                          said={said(o.open.template, o.open.reps)}
                        />
                      ) : (
                        <Waiting
                          key={o.open.note.id}
                          open={o.open}
                          title={title(o.open.template)}
                          short={o.short}
                          fresh={fresh === o.open.template}
                          onMore={waits && candidate ? () => setMore(true) : undefined}
                          onSaved={readNotes}
                        />
                      ),
                    )}
                    {proposal && (
                      <Proposal
                        key={proposal.template}
                        stop={proposal}
                        unit={unit}
                        equipment={equipment[proposal.template]}
                        connected={log.mine}
                        onPinned={() => {
                          setFresh(proposal.template);
                          setMore(false);
                          setPicked(undefined);
                        }}
                        onSaved={readNotes}
                        onOther={another && (() => setPicked(another.template))}
                        said={said(proposal.template, proposal.reps)}
                      />
                    )}
                    {!proposal && opened.length === 0 && given.length === 0 && (
                      <Nothing
                        held={list.find(firm)}
                        soon={soonest(sessions, (t) => equipment[t], now)}
                        spent={list.find((s) => s.spent && settled(s) && canOpen(s.title, equipment[s.template]))}
                        varies={list.some((s) => canOpen(s.title, equipment[s.template]))}
                      />
                    )}
                  </div>
                )}
                {given.length > 0 && !reads && <Pinned list={given} title={title} onSaved={readNotes} />}
                {list.length > 0 && (
                  <Lifts
                    stops={list}
                    sessions={sessions}
                    equipment={equipment}
                    unit={unit}
                    open={row}
                    onOpen={setRow}
                    proposed={proposal?.template}
                    busy={busy}
                    onPropose={(t) => {
                      setPicked(t);
                      document.querySelector(".sets")?.scrollIntoView({ block: "center" });
                    }}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>
      <footer>
        <a href="/method.html">What the log can say</a>
        <a href="/privacy.html">Privacy</a>
        <a href="https://github.com/Marc-Dvci/rep-eleven">Source code</a>
        <span>An independent companion for Hevy.</span>
      </footer>
    </>
  );
}

const linked = (text: string) => {
  const [before, after] = text.split(LINK);
  return after === undefined ? (
    text
  ) : (
    <>
      {before}
      <a href="/method.html">{LINK}</a>
      {after}
    </>
  );
};

/** The lifts behind one stack, the most frequent first. */
function made(sessions: Log["sessions"], reps: number, title: (template: string) => string): string {
  const by = new Map<string, number>();
  for (const s of sessions)
    for (const l of s.lifts) {
      const n = count(allSets([{ ...s, lifts: [l] }]))[reps] ?? 0;
      if (n) by.set(l.template, (by.get(l.template) ?? 0) + n);
    }
  const top = [...by].sort((a, b) => b[1] - a[1]);
  const what = reps === LONGEST ? `${reps} reps or more` : `${reps} reps`;
  if (top.length === 0) return `No set of yours ended at ${what}.`;
  const shown = top.slice(0, 5).map(([t, n]) => `${title(t)} ${n}`);
  return `${what}: ${shown.join(", ")}${top.length > 5 ? `, and ${top.length - 5} more` : ""}.`;
}

interface AccountProps {
  log: Log;
  /** Notes of this app that are still in Hevy. */
  pinned: number;
  onLeave: (withNotes: boolean) => void;
}
function Account({ log, pinned, onLeave }: AccountProps) {
  const [asks, setAsks] = useState(false);
  if (!log.mine)
    return (
      <div className="account">
        <span>Example log</span>
        {log.signIn && (
          <a className="main" href="/auth/login">
            Connect Hevy
          </a>
        )}
      </div>
    );
  return (
    <div className="account">
      {asks ? (
        <>
          <span>{pinned === 1 ? "Take your note off in Hevy too?" : "Take your notes off in Hevy too?"}</span>
          <button className="soft" onClick={() => onLeave(true)}>
            Yes
          </button>
          <button className="soft" onClick={() => onLeave(false)}>
            No
          </button>
        </>
      ) : (
        <>
          <span>{log.username}</span>
          <button className="soft" onClick={() => (pinned > 0 ? setAsks(true) : onLeave(false))}>
            Disconnect
          </button>
        </>
      )}
    </div>
  );
}
