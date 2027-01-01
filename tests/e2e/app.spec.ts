import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { name: "small laptop", width: 1366, height: 650 },
  { name: "720p", width: 1280, height: 720 },
  { name: "laptop", width: 1440, height: 900 },
  { name: "full HD", width: 1920, height: 1080 },
  { name: "phone", width: 390, height: 844 },
];
const DAY = 86_400_000;
const h1 = (page: Page) => page.getByRole("heading", { level: 1 });

test.describe("the example log", () => {
  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date("2026-12-30T12:00:00Z")));

  for (const size of SIZES)
    test(`fits a ${size.name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.route("**/api/session", (r) => r.fulfill({ json: { connected: false, signIn: true } }));
      await page.goto("/");
      await expect(h1(page)).toHaveText(/^You stopped at 10 on 1,\d{3} sets\. You did 11 on \d+\.$/);
      await expect(page.locator(".stacks svg").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      expect((await page.locator("header").boundingBox())!.height).toBeLessThan(70);
      await expect(page.getByRole("link", { name: "Connect Hevy", exact: true })).toBeVisible();
      expect((await page.locator(".name").boundingBox())!.height, "the name stays on one line").toBeLessThan(40);
      const button = (await page.getByRole("link", { name: "Connect Hevy", exact: true }).boundingBox())!;
      expect(button.x + button.width, "the button keeps the margin of the page").toBeLessThanOrEqual(size.width - 15);
      const chart = (await page.locator(".stacks svg").first().boundingBox())!;
      expect(chart.y + chart.height, "the stacks are in the window").toBeLessThan(size.height);
      // The letters themselves: browsers disagree on whether an outline belongs to the box of a text.
      const texts = await page.locator(".stacks svg text").evaluateAll((all) =>
        (all as SVGTextElement[]).map((t) => {
          const box = t.getBBox();
          const at = t.ownerSVGElement!.getBoundingClientRect();
          const [left, top] = [at.left + box.x, at.top + box.y];
          return { text: t.textContent, left, right: left + box.width, top, bottom: top + box.height };
        }),
      );
      for (const [i, a] of texts.entries()) {
        expect(a.right, `${a.text} is inside`).toBeLessThanOrEqual(size.width);
        for (const b of texts.slice(i + 1))
          expect(
            a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 5 || b.bottom <= a.top + 5,
            `${a.text} and ${b.text} stand apart`,
          ).toBe(true);
      }
    });

  test("draws a tower at 10 and almost nothing at 11", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".plate.open")).toHaveCount(1);
    const plates = (reps: number) =>
      page
        .locator(".column", { has: page.getByRole("button", { name: `${reps} reps:` }) })
        .locator(".plate")
        .count();
    expect(await plates(10)).toBeGreaterThan(10);
    expect(await plates(11)).toBe(1);
  });

  test("shows the lifts behind a stack, by mouse and by keyboard", async ({ page }) => {
    await page.goto("/");
    const caption = page.locator("figcaption").first();
    await expect(caption).toContainText("Each plate stands for");
    await page.getByRole("button", { name: "8 reps:", exact: false }).first().click();
    await expect(caption).toContainText("8 reps: Squat (Barbell)");
    await page.getByRole("button", { name: "12 reps:" }).focus();
    await page.keyboard.press("Enter");
    await expect(caption).toContainText("12 reps: ");
    await page.keyboard.press("Enter");
    await expect(caption).toContainText("Each plate stands for");
  });

  test("gives the answer of the opened set, and the next one to open", async ({ page }) => {
    await page.goto("/");
    const answer = page.locator(".answer");
    await expect(answer).toContainText("Seated Leg Curl: you kept stopping at 10. You had 15.");
    await expect(answer).toContainText("load 45\u00a0kg");
    await expect(page.locator(".next")).toContainText("Next time, don't stop at 10 on Leg Extension");
  });

  test("opens a lift in place, and proposes it instead", async ({ page }) => {
    await page.goto("/");
    const row = page.locator(".lift-row", { hasText: "Chest Fly" });
    await row.click();
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".detail")).toContainText("never went past 12");
    await page.getByRole("button", { name: "Open a set on this one instead" }).click();
    await expect(page.locator(".next")).toContainText("Next time, don't stop at 12 on Chest Fly");
    await page.locator(".lift-row", { hasText: "Bench Press (Barbell)" }).click();
    await expect(page.locator(".detail")).toContainText("Open sets are for lifts where you can let go at any rep");
  });

  test("lists the lift that goes to the limit as one without a stop", async ({ page }) => {
    await page.goto("/");
    const row = page.locator(".lift-row").last();
    await expect(row).toContainText("Pull Up");
    await expect(row).toContainText("varies");
    await row.click();
    await expect(page.locator(".detail")).toContainText("Its sets end anywhere from");
    await expect(page.locator(".detail").getByRole("button")).toHaveCount(0);
  });

  test("says what happened when Hevy wasn't connected", async ({ page }) => {
    await page.goto("/?sign-in=declined");
    await expect(page.getByRole("alert")).toContainText("access was declined");
    expect(new URL(page.url()).search).toBe("");
  });

  test("passes the accessibility rules, closed and open, on every page", async ({ page }) => {
    await page.goto("/");
    await page.waitForSelector(".stacks svg");
    await page.waitForTimeout(1200);
    for (const open of [false, true]) {
      if (open) await page.locator(".lift-row").first().click();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => [v.id, v.nodes.map((n) => n.html.slice(0, 90))])).toEqual([]);
    }
    for (const path of ["/method.html", "/privacy.html"]) {
      await page.goto(path);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
    }
  });
});

test.describe("a connected account", () => {
  const now = Date.now();
  const workout = (ago: number, id: string, title: string, reps: number, kg = 40) => ({
    id: `w${id}${ago}`,
    title: "Legs",
    start_time: new Date(now - ago * DAY).toISOString(),
    exercises: [
      {
        title,
        exercise_template_id: id,
        sets: Array.from({ length: 3 }, () => ({ type: "normal", weight_kg: kg, reps })),
      },
    ],
  });
  const log = [
    ...Array.from({ length: 12 }, (_, i) => workout(3 + 4 * i, "ext", "Leg Extension (Machine)", 10)),
    ...Array.from({ length: 14 }, (_, i) => workout(3 + 3 * i, "bench", "Bench Press (Barbell)", 8, 60)),
  ];
  interface Note {
    id: string;
    exercise_template_id: string;
    content: string;
    created_at: string;
  }
  interface Over {
    failAfter?: number;
    /** One answer is cut off on the way. */
    cut?: boolean;
    /** Times that Hevy answers with its limit on requests. */
    limited?: number;
    empty?: boolean;
    refuse?: boolean;
    notes?: Note[];
    more?: object[];
    only?: object[];
    pages?: number;
  }

  async function connect(page: Page, over: Over = {}) {
    let connected = true;
    const notes: Note[] = [...(over.notes ?? [])];
    const events: object[] = [];
    const asked: string[] = [];
    await page.route("**/api/session", (r) =>
      r.fulfill({
        json: connected
          ? { connected, signIn: true, username: "ana", until: now + 3.6e6 }
          : { connected, signIn: true },
      }),
    );
    await page.route("**/auth/logout", (r) => ((connected = false), r.fulfill({ json: { connected } })));
    let cut = false;
    let refused = 0;
    await page.route("**/api/hevy/**", (r) => {
      const url = new URL(r.request().url());
      const method = r.request().method();
      const n = Number(url.searchParams.get("page"));
      asked.push(`${method} ${url.pathname.split("/hevy/")[1]}`);
      if (method !== "GET" && over.refuse) return r.fulfill({ status: 400, json: { error: "no" } });
      if (method === "POST") {
        const { pinned_note: p } = r.request().postDataJSON() as { pinned_note: Note };
        notes.push({ ...p, id: "n1", created_at: new Date(now).toISOString() });
        return r.fulfill({ status: 201, json: {} });
      }
      const id = url.pathname.split("/pinned_notes/")[1];
      if (method === "PUT") {
        const { pinned_note: p } = r.request().postDataJSON() as { pinned_note: { content: string } };
        for (const note of notes) if (note.id === id) note.content = p.content;
        return r.fulfill({ json: {} });
      }
      if (method === "DELETE") {
        notes.splice(
          notes.findIndex((note) => note.id === id),
          1,
        );
        return r.fulfill({ json: {} });
      }
      if (url.pathname.endsWith("/workouts")) {
        if (over.empty) return r.fulfill({ json: { page: 1, page_count: 0, workouts: [] } });
        if (n === 2 && refused < (over.limited ?? 0)) {
          refused++;
          return r.fulfill({ status: 429, json: {} });
        }
        if (over.cut && n === 2 && !cut) {
          cut = true;
          return r.fulfill({ status: 200, contentType: "application/json", body: '{"page":2,"wor' });
        }
        if (over.failAfter && n > over.failAfter) return r.fulfill({ status: 404, json: {} });
        if (over.pages) {
          const workouts = Array.from({ length: 10 }, (_, i) => {
            const k = (n - 1) * 10 + i;
            return { ...workout(k * 2.34, "ext", "Leg Extension (Machine)", 10), id: `long${k}` };
          });
          return r.fulfill({ json: { page: n, page_count: over.pages, workouts } });
        }
        const all = over.only ?? [...(over.more ?? []), ...log];
        const page_count = Math.ceil(all.length / 10);
        return r.fulfill({ json: { page: n, page_count, workouts: all.slice((n - 1) * 10, n * 10) } });
      }
      if (url.pathname.endsWith("/events")) return r.fulfill({ json: { page: 1, page_count: 1, events } });
      if (url.pathname.endsWith("/user/info")) return r.fulfill({ json: { data: { weight_unit: "kg" } } });
      if (url.pathname.endsWith("/pinned_notes"))
        return r.fulfill({ json: { page: 1, page_count: 1, pinned_notes: notes } });
      return r.fulfill({
        json: {
          page: 1,
          page_count: 1,
          exercise_templates: [
            { id: "ext", title: "Leg Extension (Machine)", equipment: "machine" },
            { id: "bench", title: "Bench Press (Barbell)", equipment: "barbell" },
            { id: "row", title: "Seated Row (Machine)", equipment: "machine" },
            { id: "dip", title: "Chest Dip (Assisted)", equipment: "machine" },
          ],
        },
      });
    });
    await page.goto("/");
    return { notes, asked, events };
  }
  const OPEN = (ago: number): Note => ({
    id: "b459cba5-cd6d-463c-abd6-54f8eafcadcb",
    exercise_template_id: "ext",
    content: "Open set (Rep Eleven): on your last set, don't stop at 10. Keep going.",
    created_at: new Date(now - ago * DAY).toISOString(),
  });

  test("reads the history and proposes the machine, not the barbell", async ({ page }) => {
    await connect(page);
    await expect(h1(page)).toHaveText("You stopped at 8 on 42 sets. You never did 9.");
    await expect(page.locator(".next")).toContainText("don't stop at 10 on Leg Extension");
    await expect(page.locator(".next")).toContainText("for 12 workouts in a row");
  });

  test("pins the note only after showing it, then says that it waits", async ({ page }) => {
    const { notes } = await connect(page);
    await page.getByRole("button", { name: "Open a set", exact: true }).click();
    await expect(page.getByRole("blockquote")).toContainText("on your last set, don't stop at 10");
    expect(notes).toHaveLength(0);
    await page.getByRole("button", { name: "Pin it in Hevy" }).click();
    await expect(page.getByRole("heading", { name: "Leg Extension has an open set waiting" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("Pinned in Hevy");
    await expect(page.locator(".next")).toContainText("Log the reps you got, then come back");
    await expect(page.getByRole("link", { name: "Open Hevy" })).toHaveAttribute("href", "https://hevy.com/routines");
    await expect(page.locator(".next"), "one open set at a time").toHaveCount(1);
    expect(notes).toMatchObject([{ exercise_template_id: "ext" }]);
    await page.getByRole("button", { name: "Take the note off" }).click();
    await expect(page.locator(".next")).toContainText("don't stop at 10 on Leg Extension");
    expect(notes).toHaveLength(0);
  });

  test("gives the answer after the next workout, and turns the note into a weight", async ({ page }) => {
    const more = [
      {
        ...workout(1, "ext", "Leg Extension (Machine)", 10),
        id: "answer",
        exercises: [
          {
            title: "Leg Extension (Machine)",
            exercise_template_id: "ext",
            sets: [10, 10, 16].map((reps) => ({ type: "normal", weight_kg: 40, reps })),
          },
        ],
      },
    ];
    const { notes } = await connect(page, { notes: [OPEN(2)], more });
    await expect(page.locator(".answer")).toContainText("you kept stopping at 10. You had 16.");
    await page.getByRole("button", { name: "Pin 45\u00a0kg in Hevy" }).click();
    await expect(page.locator(".answer")).toHaveCount(0);
    await expect(page.locator(".pinned")).toContainText("Leg Extension gave 16 instead of 10 at 40 kg.");
    await expect(page.locator(".plate.open")).toHaveCount(1);
    await expect(page.locator(".next")).toHaveCount(0);
    expect(notes[0]!.content).toBe("True set (Rep Eleven): 45 kg for 10. You did 16 at 40 kg.");
  });

  test("shows what each answer would mean before the workout", async ({ page }) => {
    await connect(page);
    await expect(page.locator(".means dt")).toHaveText(["If you get 12", "If you get 15", "If you get 18"]);
    await expect(page.locator(".means dd")).toHaveText(["stay at 40\u00a0kg", "load 45\u00a0kg", "load 47.5\u00a0kg"]);
  });

  test("opens a second lift only when asked", async ({ page }) => {
    const row = Array.from({ length: 8 }, (_, i) => workout(2 + 3 * i, "row", "Seated Row (Machine)", 12));
    await connect(page, { more: row, notes: [OPEN(1)] });
    await expect(page.locator(".next")).toHaveCount(1);
    await page.getByRole("button", { name: "Open another lift too" }).click();
    await expect(page.locator(".next").nth(1)).toContainText("don't stop at 12 on Seated Row");
  });

  test("asks for less help, not more, after an assisted lift", async ({ page }) => {
    const dip = (ago: number, reps: number) => workout(ago, "dip", "Chest Dip (Assisted)", reps, 20);
    const only = [dip(1, 17), ...Array.from({ length: 8 }, (_, i) => dip(3 + 3 * i, 12))];
    const waits = { ...OPEN(2), exercise_template_id: "dip", content: OPEN(2).content.replace("10", "12") };
    const { notes } = await connect(page, { only, notes: [waits] });
    await expect(page.locator(".answer")).toContainText("5 reps past the usual stop at 20\u00a0kg of help.");
    await expect(page.locator(".answer")).toContainText("take less help: 17.5\u00a0kg");
    await page.getByRole("button", { name: "Pin 17.5\u00a0kg of help in Hevy" }).click();
    await expect(page.locator(".pinned")).toContainText("Hevy now shows 17.5 kg of help for 12.");
    expect(notes[0]!.content).toBe("True set (Rep Eleven): 17.5 kg of help for 12. You did 17 at 20 kg of help.");
  });

  test("opens nothing for someone who already goes to failure", async ({ page }) => {
    const failed = (ago: number) => {
      const w = workout(ago, "ext", "Leg Extension (Machine)", 10);
      const sets = w.exercises[0]!.sets.map((s, i) => (i === 2 ? { ...s, type: "failure" } : s));
      return { ...w, exercises: [{ ...w.exercises[0]!, sets }] };
    };
    await connect(page, { only: Array.from({ length: 9 }, (_, i) => failed(1 + 3 * i)) });
    await expect(page.locator(".next h2")).toHaveText("No set to open: yours already go to the limit");
    await expect(page.getByRole("button", { name: "Open a set", exact: true })).toHaveCount(0);
    await page.locator(".lift-row").click();
    await expect(page.locator(".detail")).toContainText("so 10 is your limit there");
    await expect(page.getByRole("button", { name: "Open a set on this one instead" })).toHaveCount(0);
  });

  test("waits for Hevy's limit on requests, and says so", async ({ page }) => {
    await connect(page, { limited: 2 });
    await expect(page.getByRole("status")).toContainText("The rest of your history follows by itself");
    await expect(page.getByRole("status")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.locator(".next")).toContainText("don't stop at 10 on Leg Extension");
  });

  test("shows a set that went past its stop by chance, on the first visit", async ({ page }) => {
    const past = { ...workout(1, "ext", "Leg Extension (Machine)", 14), id: "past" };
    await connect(page, { more: [past] });
    const chance = page.locator(".answer");
    await expect(chance).toContainText("Leg Extension: four workouts stopped at 10. Then you did 14.");
    await expect(chance).toContainText("The four workouts before had the same weight, and all ended at 10.");
  });

  test("says so when no lift has a stop to open", async ({ page }) => {
    const press = (ago: number) => ({
      ...workout(ago, "ext", "Leg Extension (Machine)", 10),
      exercises: [
        {
          title: "Leg Extension (Machine)",
          exercise_template_id: "ext",
          sets: [10, 8, 7].map((reps) => ({ type: "normal", weight_kg: 40, reps })),
        },
      ],
    });
    await connect(page, { only: Array.from({ length: 8 }, (_, i) => press(1 + 4 * i)) });
    await expect(page.locator(".next h2")).toHaveText("No set to open: yours already end at different numbers");
    await expect(page.getByRole("button", { name: "Open a set", exact: true })).toHaveCount(0);
  });

  test("ends on a next step for a log that has only begun", async ({ page }) => {
    await connect(page, { only: [1, 4].map((ago) => workout(ago, "ext", "Leg Extension (Machine)", 10)) });
    await expect(page.locator(".next h2")).toHaveText("One more workout with Leg Extension, and it can be opened");
  });

  test("quotes the lifter's own RPE in place of what the log can't say", async ({ page }) => {
    const rated = (ago: number) => {
      const w = workout(ago, "ext", "Leg Extension (Machine)", 10);
      return { ...w, exercises: w.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, rpe: 7 })) })) };
    };
    await connect(page, { only: Array.from({ length: 12 }, (_, i) => rated(1 + 3 * i)) });
    await expect(page.locator(".lead")).toContainText("By your own RPE, you had three reps left.");
    await expect(page.locator(".lead")).not.toContainText("can't say");
    await expect(page.locator(".next")).toContainText(
      "You rated these sets RPE 7: three reps left, by your own count.",
    );
  });

  test("changes nothing on the page when Hevy refuses a note", async ({ page }) => {
    const { notes } = await connect(page, { refuse: true });
    await page.getByRole("button", { name: "Open a set", exact: true }).click();
    await page.getByRole("button", { name: "Pin it in Hevy" }).click();
    await expect(page.getByRole("alert")).toContainText("Hevy didn't save it");
    expect(notes).toHaveLength(0);
  });

  test("welcomes an account without workouts, and opens the example", async ({ page }) => {
    await connect(page, { empty: true });
    await expect(h1(page)).toContainText("No sets yet");
    await page.getByRole("button", { name: "Open the example log" }).click();
    await expect(h1(page)).toContainText("You stopped at 10");
  });

  test("asks again when an answer is cut off on the way", async ({ page }) => {
    await connect(page, { cut: true });
    await expect.poll(() => page.evaluate(() => Object.values(localStorage).join())).toContain("ana");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("keeps what it has read when Hevy stops answering, and offers to try again", async ({ page }) => {
    await connect(page, { failAfter: 1 });
    await expect(page.getByRole("alert")).toContainText("Hevy stopped answering");
    await expect(page.locator(".stacks svg").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("reads ten years of training, shows the latest at once, and keeps it for the next visit", async ({ page }) => {
    const { asked } = await connect(page, { pages: 156 });
    await expect(page.locator(".stacks svg").first()).toBeVisible({ timeout: 2000 });
    await expect(h1(page)).toContainText("You stopped at 10 on 4,680 sets", { timeout: 15_000 });
    await expect(page.locator(".next")).toBeVisible();
    asked.length = 0;
    await page.reload();
    await expect(h1(page)).toContainText("4,680 sets", { timeout: 2000 });
    await expect.poll(() => asked).toContain("GET workouts/events");
    expect(asked).not.toContain("GET workouts");
  });

  test("never shows the example on the way back from Hevy", async ({ page }) => {
    await connect(page);
    await page.evaluate(() => localStorage.clear());
    await page.route("**/api/session", async (r) => {
      await new Promise((done) => setTimeout(done, 400));
      await r.fulfill({ json: { connected: true, signIn: true, username: "ana", until: now + 3.6e6 } });
    });
    await page.goto("/?sign-in=done");
    await expect(page.getByText("Opening your log")).toBeVisible();
    await expect(page.getByText("Example log")).toHaveCount(0);
    await expect(h1(page)).toHaveText("You stopped at 8 on 42 sets. You never did 9.");
    expect(new URL(page.url()).search).toBe("");
  });

  test("proposes another lift on request, and comes round to the first", async ({ page }) => {
    const row = (i: number) => workout(2 + 4 * i, "row", "Seated Row (Machine)", 12);
    await connect(page, { more: Array.from({ length: 9 }, (_, i) => row(i)) });
    await expect(page.getByText("ana", { exact: true })).toBeVisible();
    await expect(page.locator(".next")).toContainText("don't stop at 10 on Leg Extension");
    await page.getByRole("button", { name: "Suggest another lift" }).click();
    await expect(page.locator(".next")).toContainText("don't stop at 12 on Seated Row");
    await page.getByRole("button", { name: "Suggest another lift" }).click();
    await expect(page.locator(".next")).toContainText("don't stop at 10 on Leg Extension");
  });

  test("finds the answer on coming back to the page, without a reload", async ({ page }) => {
    await page.clock.install({ time: now });
    const { events } = await connect(page, { notes: [OPEN(2)] });
    await expect(page.locator(".next")).toContainText("has an open set waiting");
    events.push({ type: "updated", workout: { ...workout(-0.001, "ext", "Leg Extension (Machine)", 14), id: "gym" } });
    await page.clock.fastForward(60_000);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.locator(".answer")).toContainText("you kept stopping at 10. You had 14.");
  });

  test("keeps waiting after a hard day, and says so", async ({ page }) => {
    await connect(page, {
      notes: [OPEN(2)],
      more: [{ ...workout(1, "ext", "Leg Extension (Machine)", 8), id: "hard" }],
    });
    await expect(page.locator(".next")).toContainText("it ended at 8, before your usual 10");
    await expect(page.locator(".answer")).toHaveCount(0);
  });

  test("says that a short log is too short", async ({ page }) => {
    const few = Array.from({ length: 5 }, (_, i) => workout(3 + 4 * i, "ext", "Leg Extension (Machine)", 10));
    await connect(page, { only: few });
    await expect(h1(page)).toHaveText("15 sets so far. Too few to show where you stop.");
  });

  for (const [press, left] of [
    ["Yes", 0],
    ["No", 1],
  ] as const)
    test(`asks about the note in Hevy on Disconnect: ${press}`, async ({ page }) => {
      const { notes } = await connect(page, { notes: [OPEN(2)] });
      await expect(page.locator(".next")).toContainText("waiting");
      await page.getByRole("button", { name: "Disconnect" }).click();
      await page.getByRole("button", { name: press, exact: true }).click();
      await expect(page.getByText("Example log", { exact: true })).toBeVisible();
      expect(notes).toHaveLength(left);
    });

  test("forgets everything on Disconnect", async ({ page }) => {
    await connect(page);
    await expect(page.locator(".next")).toBeVisible();
    await page.getByRole("button", { name: "Disconnect" }).click();
    await expect(page.getByText("Example log", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
    const kept = await page.evaluate(
      () =>
        new Promise((done) => {
          const r = indexedDB.open("rep-eleven");
          r.onsuccess = () => {
            const count = r.result.transaction("kept").objectStore("kept").count();
            count.onsuccess = () => done(count.result);
          };
        }),
    );
    expect(kept).toBe(0);
  });
});
