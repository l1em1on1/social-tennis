import type { PicturedDraw, PicturedGame } from "@/lib/draw-picture";
import { APP_NAME } from "@/words/app";
import { versusWord } from "@/words/controls";
import { socialDrawWords } from "@/words/social-draw";

/** The light theme's colours (globals.css) whatever the sender's phone is set to: a chat shows everyone the same picture. */
const COLOURS = {
  court: "#0b57a8",
  courtFg: "#ffffff",
  ball: "#dff04a",
  ballFg: "#0b1f3a",
  fg: "#0b1f3a",
  muted: "#43587a",
  line: "#b9cfe6",
};

/**
 * A line a court, not the page's cards: a chat app shrinks a tall picture until its longest side fits, so the nearer a
 * busy draw stays to a phone screen's shape, the bigger its names are.
 */
const WIDTH = 1080;
const MARGIN = 24;
const COURT_WIDTH = 96;
/** Room for "20–24" and a gap each side. */
const MIDDLE_WIDTH = 124;
const SIDE_WIDTH = (WIDTH - 2 * MARGIN - COURT_WIDTH - MIDDLE_WIDTH) / 2;
const LINE = 36;
const ROW_PADDING = 10;
const ROUND_HEIGHT = 54;
const ROUND_GAP = 14;
const FOOT_HEIGHT = 64;

/** The largest canvas an iPhone draws, in pixels. */
const MAX_AREA = 16_777_216;

interface Fonts {
  text: string;
  display: string;
}

/** The app's own, whose names `next/font` makes up. */
function fontsOf(element: Element): Fonts {
  const style = getComputedStyle(element);
  return { text: style.fontFamily, display: `${style.getPropertyValue("--font-big-shoulders")}, ${style.fontFamily}` };
}

const styles = {
  title: ({ display }: Fonts) => `800 64px ${display}`,
  when: ({ text }: Fonts) => `500 34px ${text}`,
  round: ({ text }: Fonts) => `800 34px ${text}`,
  name: ({ text }: Fonts) => `500 30px ${text}`,
  winner: ({ text }: Fonts) => `800 30px ${text}`,
  score: ({ text }: Fonts) => `800 34px ${text}`,
  small: ({ text }: Fonts) => `600 22px ${text}`,
};

/** Between words, and inside one only if it's wider than the line by itself. */
function wrap(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  const fits = (line: string): boolean => context.measureText(line).width <= width;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (fits(longer)) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const letter of word) {
      if (line && !fits(line + letter)) {
        lines.push(line);
        line = "";
      }
      line += letter;
    }
  }
  return [...lines, line];
}

/** Both names on one line if there's room. Otherwise the second starts a line of its own. */
function sideLines(context: CanvasRenderingContext2D, side: string[]): string[] {
  const together = side.join(" & ");
  if (context.measureText(together).width <= SIDE_WIDTH) return [together];
  return side.flatMap((name, index) => wrap(context, index < side.length - 1 ? `${name}\u00a0&` : name, SIDE_WIDTH));
}

interface Row {
  game: PicturedGame;
  court: string[];
  side1: string[];
  side2: string[];
  height: number;
}

function layOut(context: CanvasRenderingContext2D, fonts: Fonts, game: PicturedGame): Row {
  context.font = styles.small(fonts);
  const court = wrap(context, game.court, COURT_WIDTH - 8);
  const [side1, side2] = ([1, 2] as const).map((side) => {
    context.font = game.winner === side ? styles.winner(fonts) : styles.name(fonts);
    return sideLines(context, side === 1 ? game.side1 : game.side2);
  });
  return { game, court, side1, side2, height: Math.max(court.length, side1.length, side2.length) * LINE + 2 * ROW_PADDING };
}

function write(context: CanvasRenderingContext2D, lines: string[], x: number, middle: number): void {
  lines.forEach((line, index) => context.fillText(line, x, middle + (index - (lines.length - 1) / 2) * LINE));
}

function drawRow(context: CanvasRenderingContext2D, fonts: Fonts, row: Row, top: number): void {
  const middle = top + row.height / 2;
  const sides = MARGIN + COURT_WIDTH;
  context.textAlign = "left";
  context.fillStyle = COLOURS.muted;
  context.font = styles.small(fonts);
  write(context, row.court, MARGIN, middle);
  context.fillStyle = COLOURS.fg;
  context.font = row.game.winner === 1 ? styles.winner(fonts) : styles.name(fonts);
  write(context, row.side1, sides, middle);
  context.font = row.game.winner === 2 ? styles.winner(fonts) : styles.name(fonts);
  write(context, row.side2, sides + SIDE_WIDTH + MIDDLE_WIDTH, middle);
  context.textAlign = "center";
  context.fillStyle = row.game.score ? COLOURS.court : COLOURS.muted;
  context.font = row.game.score ? styles.score(fonts) : styles.small(fonts);
  context.fillText(row.game.score ?? versusWord, sides + SIDE_WIDTH + MIDDLE_WIDTH / 2, middle);
}

/** In the fonts `element` is shown in. */
export async function drawPicture(draw: PicturedDraw, element: Element): Promise<Blob> {
  const fonts = fontsOf(element);
  // A canvas doesn't wait for a font the page hasn't used yet: it draws in the next one. Settled, not all loaded:
  // `next/font` adds a stand-in made from Arial, which an Android phone hasn't got.
  // And by the text, as a letter outside basic Latin comes in a file of its own.
  const text = JSON.stringify(draw);
  await Promise.allSettled(Object.values(styles).map((style) => document.fonts.load(style(fonts), text)));

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas to draw on");

  context.font = styles.title(fonts);
  const title = wrap(context, draw.title, WIDTH - 2 * MARGIN);
  const headHeight = title.length * 72 + 92;
  const rounds = draw.rounds.map((round) => ({ ...round, rows: round.games.map((game) => layOut(context, fonts, game)) }));
  const roundsHeight = rounds.reduce((sum, { rows }) => sum + ROUND_GAP + ROUND_HEIGHT + rows.reduce((all, row) => all + row.height, 0), 0);
  const height = headHeight + roundsHeight + FOOT_HEIGHT;

  const scale = Math.min(1, Math.sqrt(MAX_AREA / (WIDTH * height)));
  // Sizing a canvas clears it and resets its context, so it's measured before and drawn after.
  canvas.width = Math.floor(WIDTH * scale);
  canvas.height = Math.floor(height * scale);
  context.scale(scale, scale);
  context.textBaseline = "middle";

  context.fillStyle = COLOURS.courtFg;
  context.fillRect(0, 0, WIDTH, height);
  context.fillStyle = COLOURS.court;
  context.fillRect(0, 0, WIDTH, headHeight);
  context.fillStyle = COLOURS.courtFg;
  context.font = styles.title(fonts);
  title.forEach((line, index) => context.fillText(line, MARGIN, 58 + index * 72));
  context.font = styles.when(fonts);
  context.fillText(draw.when, MARGIN, headHeight - 44);

  let top = headHeight;
  for (const { round, time, rows } of rounds) {
    top += ROUND_GAP;
    context.fillStyle = COLOURS.ball;
    context.fillRect(MARGIN / 2, top, WIDTH - MARGIN, ROUND_HEIGHT);
    context.fillStyle = COLOURS.ballFg;
    context.font = styles.round(fonts);
    context.textAlign = "left";
    context.fillText(socialDrawWords.round(round), MARGIN, top + ROUND_HEIGHT / 2);
    context.textAlign = "right";
    context.fillText(time, WIDTH - MARGIN, top + ROUND_HEIGHT / 2);
    top += ROUND_HEIGHT;
    rows.forEach((row, index) => {
      if (index > 0) {
        context.fillStyle = COLOURS.line;
        context.fillRect(MARGIN, top, WIDTH - 2 * MARGIN, 2);
      }
      drawRow(context, fonts, row, top);
      top += row.height;
    });
  }

  context.textAlign = "center";
  context.fillStyle = COLOURS.muted;
  context.font = styles.small(fonts);
  context.fillText(APP_NAME, WIDTH / 2, top + FOOT_HEIGHT / 2);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The canvas made no picture"))), "image/png"),
  );
}
