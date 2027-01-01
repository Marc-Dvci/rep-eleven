/** Writes the method and privacy pages, and the figure of the method: node scripts/build_pages.ts */
import { readFileSync, writeFileSync } from "node:fs";

interface Side {
  people: number;
  sets: number;
  counts: number[];
}
const d = JSON.parse(readFileSync("data/published.json", "utf8")) as {
  logs: number;
  sets: number;
  tens: number;
  elevens: number;
  pastByChance: number;
  easy: Side;
  limit: Side;
  weightCheck: { pairs: number; people: number; percentWithin10: number; percentTooHeavy: number };
  perNext: Record<string, { limit: number; others: number }>;
};
const n = (x: number) => x.toLocaleString("en-GB");

/** One side of the comparison, drawn like the stacks of the app: the tallest column fills the rods. */
function stacks(side: Side, left: number, width: number, title: string, note: string): string {
  const cell = width / 20;
  const base = 250;
  const most = Math.max(...side.counts);
  const rows = 20;
  const pitch = 170 / rows;
  const out = [
    `<text x="${left}" y="24" class="t">${title}</text><text x="${left}" y="46" class="s">${note}</text>`,
    `<rect x="${left}" y="${base}" width="${width}" height="4" rx="2" fill="#8e989f"/>`,
  ];
  side.counts.forEach((c, i) => {
    const x = left + cell * (i + 0.5);
    const w = cell * 0.76;
    for (const s of [-1, 1])
      out.push(`<rect x="${x + s * w * 0.24 - 1}" y="66" width="2" height="${base - 66}" rx="1" fill="#b7c0c7"/>`);
    const h = (c / most) * rows;
    for (let k = 0; k < Math.ceil(h); k++) {
      const part = Math.min(1, h - k);
      const tall = Math.max(1, part * pitch - 1);
      out.push(
        `<rect x="${(x - w / 2).toFixed(1)}" y="${(base - k * pitch - part * pitch).toFixed(1)}" width="${w.toFixed(1)}" height="${tall.toFixed(1)}" rx="1" fill="#1d2227"/>`,
      );
    }
    if (i % 2 === 1 || i === 10)
      out.push(`<text x="${x}" y="${base + 26}" class="n">${i + 1 === 20 ? "20+" : i + 1}</text>`);
  });
  return out.join("\n");
}
const figure =
  (): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 284" role="img" aria-labelledby="figure-title">
<title id="figure-title">Number of sets by reps. Easy sets pile up at 8, 10 and 12. Sets taken to the limit make a hill around 6 to 8, with smaller piles at 10 and 12.</title>
<style>.t{font:700 19px "Instrument Sans",system-ui,sans-serif;fill:#14181c}.s{font:400 15px "Instrument Sans",system-ui,sans-serif;fill:#505a63}.n{font:700 15px "Instrument Sans",system-ui,sans-serif;fill:#505a63;text-anchor:middle}</style>
${stacks(d.easy, 0, 460, "Sets with reps to spare", `${n(d.easy.sets)} sets rated 8.5 or less out of 10 for effort`)}
${stacks(d.limit, 510, 455, "Sets taken to the limit", `${n(d.limit.sets)} sets rated 9.5 or more, or marked as failure`)}
</svg>`;

const page = (name: string, description: string, body: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${name}, Rep Eleven</title>
    <meta name="description" content="${description}" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="/page.css" />
  </head>
  <body>
    <header><a href="/">Rep Eleven</a></header>
    <main>
${body}
    </main>
  </body>
</html>
`;

writeFileSync(
  "public/method.html",
  page(
    "What the log can say",
    "Why reps pile up at round numbers, what that says about a set, and what only an open set can say.",
    `      <h1>Reps pile up where the plan ends, and scatter where the muscle does</h1>
      <p>People have put their own workout logs on GitHub as public files, exported from Hevy and other trackers. In ${d.logs} of them there are ${n(d.sets)} working sets. Nothing here comes from the accounts that connect to Rep Eleven. In those files, ${n(d.tens)} sets ended at 10 and
      ${n(d.elevens)} at 11. Not one of the ${d.logs} logs has more 11s than 10s.</p>
      <p>A muscle doesn't count, so something else ended many of those sets: the plan, or a box ticked with last time's number still in it, which is what Hevy fills in. The log can't tell the two apart, and an open set can, because it has to be
      counted. Some of these lifters also wrote down how hard each set was, which makes it possible to check.</p>
      <figure>${figure()}</figure>
      <p>With reps to spare, sets pile up at 8, 10 and 12, and the numbers between them are nearly empty. At the limit the piles shrink, and a hill rises around 6 to 8.</p>
      <p>The change shows person by person as well. This table counts how many sets end at a round number for each set that goes one rep further, for the median lifter.</p>
      <div class="wide"><table>
        <thead><tr><th scope="col">Round number</th><th scope="col">Sets at the limit</th><th scope="col">All other sets</th></tr></thead>
        <tbody>
${Object.entries(d.perNext)
  .map(
    ([r, v]) =>
      `          <tr><th scope="row">${r} for each ${Number(r) + 1}</th><td><b>${v.limit.toFixed(1)}</b></td><td><b>${v.others.toFixed(1)}</b></td></tr>`,
  )
  .join("\n")}
        </tbody>
      </table></div>
      <p>The number under your headline comes from here. At the limit there are about two 11s for every five 10s, so of the sets that end at 10 or 11, two in seven would be 11s.</p>
      <h2>What Rep Eleven concludes from your log</h2>
      <p>Warm-ups are left out, marked or not: a set counts as work from 90% of the day's heaviest weight for that lift. A rep count is called a habit when at least 20 sets end there, a tenth of the log or more, and it stands three times above the counts beside it, and half as high again as each of them. Published sets at the limit stay below that at every round number.</p>
      <p>A habit is a fact about when you stop. It doesn't say how many reps were left. I tried to compute that number from the log and tested it on lifters who had marked their hardest sets: repeating what they did in their last three workouts was 1.8 reps off on average, and the best formula was 2.1 off. So Rep Eleven never guesses it. It proposes one set with no number to stop at, and that set answers.</p>
      <p>If you write down an RPE, the page quotes you: RPE 7 means that you counted on three more reps. The open set then checks your count, which is the useful part for anyone who trains by RPE.</p>
      <h2>When it has already happened</h2>
      <p>In ${d.pastByChance} of the ${d.logs} published logs, four workouts in a row ended at the same number, and within two weeks a set went at least two reps further with no less weight. That is fast for
      new strength, so most of those reps were probably there all along. Until your first open set has its answer, Rep Eleven looks for such a set in your log and shows you the one that went furthest.</p>
      <h2>Which lift to open</h2>
      <p>The one that has gone the most workouts in a row without passing its stop: at least four, with half of the sets or more ending exactly there. Without such a lift, it is the one that comes nearest, and the page says how sure it is. It has to be a lift you can put down at any rep: on a machine or a cable, with dumbbells,
      or a pull-up or a dip, which Hevy counts as machines too. Squats, leg presses, deadlifts, lunges, Olympic lifts, and dumbbell presses on the bench or overhead are never proposed. A lift whose sets end anywhere has no stop, and the list says that it varies.</p>
      <p>A lift that already goes to the limit is left alone. When you marked a set as failure or RPE 9.5 and up in half of the workouts since the last time you went further, or in two of the latest three, its stop is your limit and there is nothing to open.</p>
      <h2>From the answer to a weight</h2>
      <p>Only a set that goes past the old stop is an answer. One that ends at it again may be the limit or the habit, so the note stays on.</p>
      <p>This is a formula too, but it starts from reps that were really done. Each rep is taken as worth a thirtieth of the weight (the Epley formula). 15 reps at 40 kg make 45 kg the weight for a set that ends at 10, once rounded down to a plate. The weight goes up by a fifth at most in one step.</p>
      <p>The formula only sees the weight you log. On a weighted pull-up or dip, your body is most of the load, so the page goes up by one plate. On an assisted one the logged weight is help, so less of it is the next step. Without any weight, it is a harder version or a first small plate.</p>
      <p>I checked this on the published logs, with ${d.weightCheck.pairs} pairs of all-out sets by ${d.weightCheck.people} people: a long set, and a heavier one of 8 to 12 reps on the same lift within two weeks. From the first, the
      formula came within 10% of the weight of the second in ${d.weightCheck.percentWithin10}% of the pairs. It was usually a little light, and more than 5% too heavy in ${d.weightCheck.percentTooHeavy}% of them.</p>
      <h2>Why it matters</h2>
      <p>Stopping short is a fair choice, and often a good one. But most lifters don't know that they do it: when 160 trained men were asked to load the bench press with their usual weight for 10 reps and
      then to go to the limit, <a href="https://pubmed.ncbi.nlm.nih.gov/29112055/">they did 16 on average</a>.</p>`,
  ),
);

writeFileSync(
  "public/privacy.html",
  page(
    "Privacy",
    "What Rep Eleven reads from Hevy, where it goes and how to remove it.",
    `      <h1>Your log goes from Hevy to your own browser</h1>
      <p>Rep Eleven is an independent companion for Hevy, run by Marc Donovici in France. It is not made or endorsed by Hevy.</p>
      <h2>What it reads, and why</h2>
      <ul>
        <li><b>Workouts</b>, to count where your sets stop.</li>
        <li><b>Exercises</b>, to know which ones are done on a machine or with dumbbells.</li>
        <li><b>Pinned notes</b>, to find the open sets it has pinned. It adds, changes or removes only its own notes, one at a time, when you press the button.</li>
        <li><b>Your username and weight unit</b>, to show them.</li>
      </ul>
      <h2>Where it is kept</h2>
      <p>The counting runs in your browser, and your workouts are stored there so that the next visit is quick. The server signs you in and passes your requests to Hevy without storing them. Your sign-in is
      kept in an encrypted cookie that only this server can read, for 90 days after your last visit.</p>
      <p>There are no ads, no analytics and no artificial intelligence service. Nothing is shared with anyone, and the workouts of connected accounts are never put together. The figures about other lifters come from
      logs that their owners published on GitHub. The site runs on Cloudflare.</p>
      <h2>How to remove it</h2>
      <p>Press Disconnect. That deletes the workouts from this browser, and the sign-in cookie. If a note of Rep Eleven is still pinned in Hevy, it asks whether to take it off as well. You can also end the access from Hevy, under Settings, in Apps and AI plugins.</p>
      <h2>Your rights</h2>
      <p>Rep Eleven relies on your consent, which you give when you connect and take back when you disconnect. For a question or a request under the GDPR, write through
      <a href="https://github.com/Marc-Dvci">GitHub</a>. You can also complain to the <a href="https://www.cnil.fr/en">CNIL</a>.</p>`,
  ),
);
console.log("method.html, privacy.html");
