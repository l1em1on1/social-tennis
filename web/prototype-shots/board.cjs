// One image to choose from: each design proposal for a member's view of the draw, side by side, with what it's for.
const fs = require("fs");
const { chromium } = require("/home/l1em1on1/AI/social-tennis/.claude/worktrees/prototype-social-draw-courts/web/node_modules/@playwright/test");

const shots = "/tmp/proto-shots";
const proposals = [
  {
    key: "A",
    title: "1 · Court diagrams",
    idea: "Every round, each game drawn on a court seen from above, partners side by side, the net between the sides.",
    good: "Reads as tennis at a glance. You see where you stand and who's across the net.",
    cost: "Long on a phone: a court for every game in every round (4 rounds × 3 courts is 12 drawings).",
  },
  {
    key: "B",
    title: "2 · Your night + the board",
    idea: "Your rounds first, as cards to swipe: time, court, who with, who against. Then a scoreboard of everyone's court each round.",
    good: "Answers “where am I next?” straight away. The board stays small however big the night.",
    cost: "The board shows courts, not partners: who you play with is on your cards only.",
  },
  {
    key: "C",
    title: "3 · Courts, round by round",
    idea: "The club's courts side by side, as they stand, one round at a time. Tap a round; your line sits on top.",
    good: "One round fits one screen and looks like the venue on the night.",
    cost: "The whole night takes taps, and names are short (“Pat V.”) to fit a court.",
  },
  {
    key: "D",
    title: "4 · Order of play",
    idea: "A courtside noticeboard, like a tournament's order of play: each round, each court a line, names as a club prints them.",
    good: "The whole night at a glance, dense, and very tennis. Works with any number of courts.",
    cost: "Initials and capitals (“A. MORGAN”); less of a picture than a court drawing.",
  },
];

const img = (file) => `data:image/png;base64,${fs.readFileSync(`${shots}/${file}`).toString("base64")}`;
const column = (p) => `
  <section>
    <h2>${p.title}</h2>
    <p class="idea">${p.idea}</p>
    <p><b>Good:</b> ${p.good}</p>
    <p><b>Costs:</b> ${p.cost}</p>
    <img src="${img(`p-${p.key}-card.png`)}">
  </section>`;

const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><style>
  body { margin: 0; padding: 32px; background: #e6f0fa; font: 15px/1.4 system-ui, sans-serif; color: #0b1f3a; }
  h1 { margin: 0 0 4px; font-size: 30px; } .sub { margin: 0 0 24px; color: #43587a; }
  .row { display: grid; grid-template-columns: repeat(5, 300px); gap: 24px; align-items: start; }
  section { background: #fff; border-radius: 10px; padding: 14px; box-shadow: 0 2px 8px #0b1f3a22; }
  section.now { background: #f3f6fa; } section.now img { opacity: .9; }
  h2 { margin: 0 0 8px; font-size: 19px; } p { margin: 0 0 6px; font-size: 13px; } .idea { color: #43587a; }
  img { width: 100%; margin-top: 8px; border-radius: 6px; border: 1px solid #c9d9ec; }
</style></head><body>
  <h1>The draw, for members: four designs to choose from</h1>
  <p class="sub">Thursday Club Night, 17 December: two courts, the second for singles, seen by Alex Morgan on a phone. Your own name is in the ball's yellow. Pick one, or mix them (say, 4's board with 2's cards on top).</p>
  <div class="row">
    <section class="now"><h2>Today, for comparison</h2><p class="idea">Each round as a list: Court 1, the two sides, then Court 2.</p><p>&nbsp;</p><p>&nbsp;</p><img src="${img("p-now-card.png")}"></section>
    ${proposals.map(column).join("")}
  </div>
</body></html>`;

fs.writeFileSync(`${shots}/board.html`, html);
(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/chromium" });
  const page = await browser.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`file://${shots}/board.html`);
  await page.screenshot({ path: `${shots}/board.png`, fullPage: true });
  await browser.close();
  console.log("board written");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
