# Rep Eleven

[![tests](https://github.com/Marc-Dvci/rep-eleven/actions/workflows/tests.yml/badge.svg)](https://github.com/Marc-Dvci/rep-eleven/actions/workflows/tests.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-1d2227)](LICENSE)
[![open the app](https://img.shields.io/badge/open-rep--eleven.pages.dev-ff5c00)](https://rep-eleven.pages.dev)

[![A row of gym weight stacks, one for each number of reps. The stack at 10 towers over the others, and the rods at 11 are almost bare](docs/images/stacks.png)](https://rep-eleven.pages.dev)

**Rep Eleven shows where your Hevy sets really stop, and opens one of them to find out what was left.**

[Open it](https://rep-eleven.pages.dev) · [What the log can say](https://rep-eleven.pages.dev/method) · [How it works](#how-it-works) · [Run it](#run-it)

If your muscles decided when a set ends, your log would be full of 9s, 11s and 13s. It probably isn't. In 69 workout logs that people have put on GitHub as public files, 36,528 sets ended at 10
and 5,159 at 11, and not one of those logs has more 11s than 10s. Most likely the plan ended those sets, and nobody found out what was left. It can be a lot: when [160 trained men](https://pubmed.ncbi.nlm.nih.gov/29112055/) took their usual bench
press for 10 to the limit, they averaged 16.

Rep Eleven draws your own log as a row of weight stacks, one for each number of reps. If a set of yours has ever gone well past its usual stop by chance, it finds it and shows you: four workouts
stopped at 10, and then you did 14 with the same weight. Then it picks the lift that has kept its stop the longest, and pins a note to it in Hevy: on your last set, don't stop at 10. After that
workout, the answer is on the page.

![Seated Leg Curl: you kept stopping at 10. You had 15. Below it, the weight that makes a set end at 10, ready to pin in Hevy](docs/images/answer.png)

## For judges

| Criterion (Insight) | Where it is answered |
|---|---|
| Sound reasoning | [The method page](https://rep-eleven.pages.dev/method): easy sets pile up at round numbers, and sets at the limit spread out. The weight formula was checked on 675 pairs of all-out sets. The figures are in [`data/published.json`](data/published.json) |
| Honest about what the data can say | A log shows when you stop, and only a set that goes past the stop shows what was left. If you log RPE, the page quotes your own count, and the open set checks it. The app looks for one that already happened ([`src/core/chance.ts`](src/core/chance.ts)), and proposes the next one ([`src/core/lifts.ts`](src/core/lifts.ts)) |
| Leads to a decision | An open set today, and after it the weight that makes a 10 end at 10 ([`src/core/open.ts`](src/core/open.ts)). A log without a lift to open gets its next step too |
| Fit with Hevy | The note shows on the exercise in Hevy during the workout, and the answer is read from the workout you save |

To try it with your own account, open [rep-eleven.pages.dev](https://rep-eleven.pages.dev) and press **Connect Hevy**. Your stacks appear at once and fill up as the older workouts arrive. The page
also opens on an example log, where one set has already been opened.

## How it works

1. The server signs you in with Hevy and passes your requests on. It stores nothing: the sign-in lives in an encrypted cookie in your browser.
2. Your browser reads the workouts, newest first, and keeps them on your device. The next visit only asks Hevy for what changed.
3. Warm-ups are left out, marked or not: a set counts as work from 90% of the day's heaviest weight for that lift ([`src/core/log.ts`](src/core/log.ts)).
4. A rep count is a habit when at least 20 sets and a tenth of the log end there, and it stands three times above its neighbours. Published sets taken to the limit stay below that at every round number
   ([`src/core/stacks.ts`](src/core/stacks.ts)).
5. A set by chance is one that went two reps or more past a stop held for four workouts, within two weeks and with no less weight. 39 of the 69 published logs have one
   ([`src/core/chance.ts`](src/core/chance.ts)).
6. The lift to open is the one that has gone the most workouts in a row without passing its stop, with at least half of its sets ending exactly there. Without one, it is the lift that comes nearest, and the page says how sure it is. Three possible answers show what each would mean for the weight, before the workout. It is always a lift that you can put down at any rep: on a machine, a cable or with dumbbells, a pull-up or a dip, and never one whose sets you already mark as failure or RPE 9.5 and up.
7. The note goes to Hevy after you have read it and pressed Pin. The last set of your next workout with that lift is the answer, or an earlier one that went further with no less weight. A set that ends before the old stop counts as a hard day, and the note stays
   on. One press turns the answer into the new weight, or into less help on an assisted lift.

| Hevy API | What it does here |
|---|---|
| OAuth | Connects the account, with read access to workouts and permission to pin notes |
| `GET /v1/workouts`, `/v1/workouts/events` | The whole history once, then only the changes |
| `GET /v1/exercise_templates` | Tells machines and dumbbells from barbells |
| `GET`, `POST`, `PUT`, `DELETE /v1/pinned_notes` | Pins the open set, finds it again on any device, turns it into a weight, takes it off |
| `GET /v1/user/info` | Shows weights in your unit |

## Run it

Node 22 or newer.

```sh
npm ci
npm run dev            # the page on the example log, no keys: http://localhost:5173
```

With sign-in, create an app at [developers.hevy.com/apps](https://developers.hevy.com/apps) with `http://localhost:8787/auth/callback` as its redirect address and the permissions
`read-workout`, `modify-exercise` and `read-profile`. Copy `.dev.vars.example` to `.dev.vars`, fill it in, then:

```sh
npm run build
npm start              # http://localhost:8787
```

## Tests

| Kind | Tests | What they cover |
|---|---|---|
| Unit | 88 | The stacks, the habit against published sets, the set by chance, the lift to open, the reps left by RPE, the note, the answer, the next weight, the words |
| Integration | 23 | Sign-in, the encrypted session, the short list of Hevy calls the server passes on |
| Browser | 37 | The built page at five sizes, the whole path from the note to the answer, a ten-year history, axe-core accessibility rules |

`npm test` runs the first two in a new random order, with 99% of the lines of `src/core` covered. `npm run test:e2e` runs the third.

## Layout

- `src/core/` from a workout to the stacks, the lift to open and the answer
- `src/app/` the page, `src/hevy/` the calls to Hevy
- `worker/` sign-in and relay, on Cloudflare Pages
- `data/` the counts from published logs, `scripts/` the method page built from them

## Licence

[MIT](LICENSE). Rep Eleven is an independent companion for Hevy.
