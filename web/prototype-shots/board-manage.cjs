// One image to choose from: the managers' week page today, and three designs in the members' design 2.
const fs = require("fs");
const { chromium } = require("/home/l1em1on1/AI/social-tennis/.claude/worktrees/prototype-social-draw-courts/web/node_modules/@playwright/test");

const shots = "/tmp/proto-shots";
const columns = [
  {
    file: "mb-now.png",
    title: "Today, for comparison",
    idea: "The week, then every round's courts as rows of buttons, then the list (three buttons a row), then two forms to add someone.",
    good: "Everything is there.",
    cost: "About 4,000 pixels of scrolling on a phone; the list and the draw say the same names twice.",
    now: true,
  },
  {
    file: "mb-M1.png",
    title: "M1 · One board for the night",
    idea: "The list and the draw are one board, in list order: each name with level, gender and rating, and its court each round. The bench below.",
    good: "The whole night and the list on one screen, like the members' board. Tap two courts in a round to swap; tap the bench, then a row, to give a place.",
    cost: "Courts, not partners: swapping partner for opponent on one court needs another view. ⋯ hides sort and take off.",
  },
  {
    file: "mb-M2.png",
    title: "M2 · Draw, List, Week tabs",
    idea: "The page in three tabs. Draw: one round at a time, each court a card of names to tap, the bench below.",
    good: "Short, one-handed, and a swap shows who partners whom.",
    cost: "The list and the week's settings are a tab away; the whole night takes tapping through rounds.",
  },
  {
    file: "mb-M3.png",
    title: "M3 · Planner, all on one page",
    idea: "The week in one line (Change ⋯), every round's courts as cards two abreast, then a slim list: drag ≡ to sort, ⋯ to take off, one button to add.",
    good: "Everything still on one page, at about half today's length, and swaps show partners.",
    cost: "Still scrolls when the night has many rounds; dragging needs a button way too, for keyboards.",
  },
];

const img = (file) => `data:image/png;base64,${fs.readFileSync(`${shots}/${file}`).toString("base64")}`;
const column = (c) => `
  <section class="${c.now ? "now" : ""}">
    <h2>${c.title}</h2>
    <p class="idea">${c.idea}</p>
    <p><b>Good:</b> ${c.good}</p>
    <p><b>Costs:</b> ${c.cost}</p>
    <img src="${img(c.file)}">
  </section>`;

const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><style>
  body { margin: 0; padding: 32px; background: #e6f0fa; font: 15px/1.4 system-ui, sans-serif; color: #0b1f3a; }
  h1 { margin: 0 0 4px; font-size: 30px; } .sub { margin: 0 0 24px; color: #43587a; }
  .row { display: grid; grid-template-columns: repeat(4, 320px); gap: 24px; align-items: start; }
  section { background: #fff; border-radius: 10px; padding: 14px; box-shadow: 0 2px 8px #0b1f3a22; }
  section.now { background: #f3f6fa; }
  h2 { margin: 0 0 8px; font-size: 19px; } p { margin: 0 0 6px; font-size: 13px; } .idea { color: #43587a; }
  img { width: 100%; margin-top: 8px; border-radius: 6px; border: 1px solid #c9d9ec; }
</style></head><body>
  <h1>A week's page, for its managers: three designs to choose from</h1>
  <p class="sub">Thursday Club Night, 10 December, as Jo runs it on a phone: two courts, one place empty, nobody waiting. Each design shows one name picked mid-swap (in yellow), with the bar that says what a second tap does.</p>
  <div class="row">${columns.map(column).join("")}</div>
</body></html>`;

fs.writeFileSync(`${shots}/board-manage.html`, html);
(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
  const page = await browser.newPage({ viewport: { width: 1450, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`file://${shots}/board-manage.html`);
  await page.screenshot({ path: `${shots}/board-manage.png`, fullPage: true });
  await browser.close();
  console.log("board written");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
