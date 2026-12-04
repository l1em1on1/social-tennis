import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { SocialList, type SocialListEntry } from "./social-list";

const id = (n: number) => `00000000-0000-4000-8000-0000000006${String(n).padStart(2, "0")}`;

const player = (
  n: number,
  name: string,
  level: number | null,
  gender: "Male" | "Female" | null,
  extra: { rating?: number; singles?: boolean; genderUnset?: boolean } = {},
): SocialListEntry => ({
  id: id(n),
  playerId: `00000000-0000-4000-8000-0000000007${String(n).padStart(2, "0")}`,
  name,
  guest: false,
  happyToPlaySingles: extra.singles ?? false,
  details: { level, gender, rating: extra.rating ?? 1, genderUnset: extra.genderUnset ?? false },
});

const guest = (n: number, name: string, rating: number): SocialListEntry => ({
  id: id(n),
  playerId: null,
  name,
  guest: true,
  happyToPlaySingles: false,
  details: { level: null, gender: null, rating, genderUnset: false },
});

const JO = player(1, "Jo Bennett", 4, "Male", { rating: 12 });
const NIA = player(2, "Nia Brooks", 3, "Female", { singles: true });
const ALEX = player(3, "Alex Morgan", 3, "Female");
const PAT = guest(4, "Pat Visitor", 3);
const ELLA = player(5, "Ella Grant", 2, "Female", { singles: true });
const CHRIS = player(6, "Chris Lee", 2, null, { singles: true });
const SAM = player(7, "Sam Morgan", null, null);

const meta = {
  title: "Socials/SocialList",
  component: SocialList,
  // One court this week: four play, two wait, and a Maybe.
  args: {
    socialId: "00000000-0000-4000-8000-000000000051",
    date: "2026-11-26",
    courts: 1,
    singles: "Allowed",
    ins: [JO, NIA, ALEX, PAT, ELLA, CHRIS],
    maybes: [SAM],
    cut: { playing: 4, doublesCourts: 1, singlesCourts: 0 },
    editable: true,
  },
} satisfies Meta<typeof SocialList>;
export default meta;
type Story = StoryObj<typeof meta>;

const names = (canvas: Parameters<NonNullable<Story["play"]>>[0]["canvas"], list: string) =>
  within(canvas.getByRole("list", { name: list }))
    .getAllByRole("listitem")
    .map((row) => (row.querySelector("p")?.textContent ?? "").replace(/\s+/g, " ").trim());

/** An open week (#15): playing cut from the top by its one court, the rest waiting in order, a guest, and a Maybe. */
export const OpenWeek: Story = {
  play: async ({ canvas }) => {
    await expect(names(canvas, "Playing")).toEqual(["1. Jo Bennett", "2. Nia Brooks", "3. Alex Morgan", "4. Pat Visitor Guest"]);
    await expect(names(canvas, "Waiting")).toEqual(["5. Ella Grant", "6. Chris Lee"]);
    await expect(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("listitem")).toHaveTextContent("Sam Morgan");
    // What its managers see of each: Level, gender and Rating, never an email.
    await expect(canvas.getByText("Level 4 · Male · Rating 12")).toBeVisible();
    await expect(canvas.getByText("Rating 3")).toBeVisible();
    await expect(canvas.getByRole("heading", { name: /Playing \(4\)/ })).toHaveTextContent("1 doubles court, of 1 court");
    // The top can't go up, the bottom can't go down, and a Maybe has no place to move.
    await expect(canvas.getByRole("button", { name: "Move Jo Bennett up" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "Move Chris Lee down" })).toBeDisabled();
    await expect(canvas.queryByRole("button", { name: "Move Sam Morgan up" })).toBeNull();
  },
};

/** Moving someone shows at once, keeps focus on the button, and says where they are: two quick taps take a waiting player into a place. */
export const Moved: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Move Ella Grant up" }));
    // Into the last place: her row moves to the other list, and focus follows it.
    await waitFor(() => expect(names(canvas, "Playing")[3]).toBe("4. Ella Grant"));
    await expect(canvas.getByRole("button", { name: "Move Ella Grant up" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Move Ella Grant up" }));
    await waitFor(() => expect(names(canvas, "Playing")).toEqual(["1. Jo Bennett", "2. Nia Brooks", "3. Ella Grant", "4. Alex Morgan"]));
    await expect(canvas.getByRole("button", { name: "Move Ella Grant up" })).toHaveFocus();
    await expect(names(canvas, "Waiting")).toEqual(["5. Pat Visitor Guest", "6. Chris Lee"]);
    await expect(canvas.getByRole("status")).toHaveTextContent("Ella Grant moved up to place 3, playing.");
  },
};

/**
 * With singles allowed and two courts, two left over get the second court for singles when two or more on the list
 * ticked it, wherever they are (the owner, 2026-12-03, #120): the draw puts those who ticked on it in turns, so a move
 * doesn't change who plays. Pat and Sam, the last two, didn't tick; Nia and Ella, at the top, did.
 */
export const SinglesCourt: Story = {
  args: { courts: 2, ins: [NIA, ELLA, JO, ALEX, PAT, SAM], maybes: [] },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: /Playing \(6\)/ })).toHaveTextContent(
      "1 doubles court and a singles court, of 2 courts",
    );
    await expect(canvas.queryByRole("list", { name: "Waiting" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Move Nia Brooks down" }));
    await waitFor(() => expect(names(canvas, "Playing")[1]).toBe("2. Nia Brooks"));
    await expect(canvas.getByRole("heading", { name: /Playing \(6\)/ })).toHaveTextContent(
      "1 doubles court and a singles court, of 2 courts",
    );
    await expect(canvas.getByRole("status")).toHaveTextContent("Nia Brooks moved down to place 2, playing.");
  },
};

/** One tick isn't enough for a singles court: with only Nia ticking, the two left over wait for a fourth. */
export const OneTick: Story = {
  args: { courts: 2, ins: [NIA, JO, ALEX, PAT, SAM, { ...ELLA, happyToPlaySingles: false }], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: /Playing \(4\)/ })).toHaveTextContent("1 doubles court, of 2 courts");
    await expect(names(canvas, "Waiting")).toEqual(["5. Sam Morgan", "6. Ella Grant"]);
  },
};

/** One sheet takes anyone off, which each name's button opens with theirs; a guest just comes off. */
export const TakeOff: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Take off Pat Visitor" }));
    const pat = page.getByRole("dialog", { name: "Take Pat Visitor off the list?" });
    await expect(pat).toHaveTextContent("Pat Visitor comes off this week's list.");
    await userEvent.click(within(pat).getByRole("button", { name: "Close" }));

    await userEvent.click(canvas.getByRole("button", { name: "Take off Sam Morgan" }));
    const sam = page.getByRole("dialog", { name: "Take Sam Morgan off the list?" });
    await expect(sam).toHaveTextContent("They can reply again, and go to the end.");
    await expect(within(sam).getByRole("button", { name: "Take off the list" })).toBeVisible();
  },
};

/**
 * On the night its managers still take anyone off (#120), but replies are closed: a Player taken off can't reply again,
 * so the sheet says only a manager can put them back (#344 review).
 */
export const TakeOffUnderWay: Story = {
  args: { over: true },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Take off Sam Morgan" }));
    const sam = page.getByRole("dialog", { name: "Take Sam Morgan off the list?" });
    await expect(sam).toHaveTextContent(
      "Sam Morgan comes off this week's list, with no reply. Replies are closed, so only a manager can put them back.",
    );
    await expect(sam).not.toHaveTextContent(/reply again/);
  },
};

/** A week under way, for women only: the list as it stands, nothing to move, and Sam's gender marked as not set. */
export const UnderWay: Story = {
  args: {
    courts: 2,
    singles: "None",
    ins: [ALEX, NIA, ELLA, { ...SAM, details: { ...SAM.details!, genderUnset: true } }],
    maybes: [],
    editable: false,
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryAllByRole("button")).toEqual([]);
    await expect(within(canvas.getByRole("list", { name: "Playing" })).getAllByRole("listitem")[3]).toHaveTextContent(
      /Sam Morgan\s*Gender not set/,
    );
    await expect(canvas.getByText("No level · Rating 1")).toBeVisible();
  },
};

/**
 * As members see it (#15 PR 4b): names only, with the Guest badge, and nothing to move. The line of those waiting
 * counts from its first, as a member's own place says it ("Waiting: 1st").
 */
export const ForMembers: Story = {
  args: {
    ins: [JO, NIA, ALEX, PAT, ELLA, CHRIS].map((entry) => ({ ...entry, details: null })),
    maybes: [{ ...SAM, details: null }],
    editable: false,
  },
  play: async ({ canvas }) => {
    await expect(names(canvas, "Playing")).toEqual(["1. Jo Bennett", "2. Nia Brooks", "3. Alex Morgan", "4. Pat Visitor Guest"]);
    await expect(names(canvas, "Waiting")).toEqual(["1. Ella Grant", "2. Chris Lee"]);
    await expect(canvas.queryByText(/Rating|Level/)).toBeNull();
    await expect(canvas.queryAllByRole("button")).toEqual([]);
  },
};

/**
 * A week that's off, as members see it (#332 review): the list is kept for its coming back, but nobody plays, so it's
 * the Ins in order, with no places or courts.
 */
export const Off: Story = {
  args: {
    ins: [JO, NIA, ALEX, PAT, ELLA].map((entry) => ({ ...entry, details: null })),
    maybes: [{ ...SAM, details: null }],
    editable: false,
    off: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: /^In \(5\)/ })).toHaveTextContent("it's off, so nobody plays");
    await expect(names(canvas, "In")).toEqual([
      "1. Jo Bennett",
      "2. Nia Brooks",
      "3. Alex Morgan",
      "4. Pat Visitor Guest",
      "5. Ella Grant",
    ]);
    await expect(canvas.queryByRole("list", { name: "Playing" })).toBeNull();
    await expect(canvas.queryByRole("list", { name: "Waiting" })).toBeNull();
    await expect(canvas.queryByText(/court/)).toBeNull();
    await expect(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("listitem")).toHaveTextContent("Sam Morgan");
  },
};

/** A week played with too few for a court: as it was, with no "yet" about it. */
export const PlayedTooFew: Story = {
  args: {
    ins: [ALEX, ELLA].map((entry) => ({ ...entry, details: null })),
    maybes: [],
    cut: { playing: 0, doublesCourts: 0, singlesCourts: 0 },
    editable: false,
    over: true,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not enough in for a court: four make one.")).toBeVisible();
    await expect(names(canvas, "Waiting")).toEqual(["1. Alex Morgan", "2. Ella Grant"]);
  },
};

/** A week played with nobody on it. */
export const PlayedEmpty: Story = {
  args: { ins: [], maybes: [], cut: { playing: 0, doublesCourts: 0, singlesCourts: 0 }, editable: false, over: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nobody's on the list.")).toBeVisible();
  },
};

/**
 * Once the draw's made (#16), its places are the top of the list, and the list says moving someone out of them
 * changes the draw: before, in words, and as it happens, aloud. A move across the line hands that place on.
 */
export const WithADraw: Story = {
  args: { drawn: { places: 4, doublesCourts: 1, singlesCourts: 0 } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("heading", { name: /Playing \(4\)/ })).toHaveTextContent("in the draw, on 1 doubles court");
    await expect(
      canvas.getByText("The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round."),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Move Pat Visitor down" }));
    await waitFor(() => expect(names(canvas, "Waiting")).toEqual(["5. Pat Visitor Guest", "6. Chris Lee"]));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Pat Visitor moved down to place 5, waiting. Ella Grant takes their place in the draw.",
    );
    await expect(canvas.getByRole("button", { name: "Move Pat Visitor down" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Move Chris Lee up" }));
    await waitFor(() => expect(names(canvas, "Waiting")).toEqual(["5. Chris Lee", "6. Pat Visitor Guest"]));
    await expect(canvas.getByRole("status")).toHaveTextContent("Chris Lee moved up to place 5, waiting.");
  },
};

/**
 * After someone left with nobody waiting (#16), as members see it: the draw keeps its eight places, so all seven In
 * play, though the courts' cut would fill one court and leave three waiting, and it says a place is empty.
 */
export const DrawnWithAnEmptyPlace: Story = {
  args: {
    courts: 2,
    ins: [JO, NIA, ALEX, CHRIS, ELLA, PAT, guest(8, "Robin Fairway", 2)].map((entry) => ({ ...entry, details: null })),
    maybes: [{ ...SAM, details: null }],
    drawn: { places: 8, doublesCourts: 2, singlesCourts: 0 },
    editable: false,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: /Playing \(7\)/ })).toHaveTextContent(
      "in the draw, on 2 doubles courts, a place empty",
    );
    await expect(names(canvas, "Playing")).toHaveLength(7);
    await expect(canvas.queryByRole("list", { name: "Waiting" })).toBeNull();
  },
};

/** Nobody's in yet. */
export const Empty: Story = {
  args: { ins: [], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nobody's in yet.")).toBeVisible();
  },
};
