import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { SocialListPlanner } from "./social-list-planner";
import type { SocialListEntry } from "./social-list";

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
  title: "Socials/SocialListPlanner",
  component: SocialListPlanner,
  // One court this week: four play, two wait, and a Maybe. On a card's surface, as the page puts it.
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
  decorators: [
    (Story) => (
      <div className="rounded-md bg-surface p-4 shadow-card">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SocialListPlanner>;
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

/** Each row as seen: its place, the name, and its details' line, "1 Jo Bennett · L4 · M · R12". */
const rows = (canvas: Canvas) =>
  within(canvas.getByRole("list", { name: "On the list" }))
    .getAllByRole("listitem")
    .map((row) => {
      const [place, name, details] = [
        row.querySelector("span")?.textContent,
        row.querySelector("p")?.textContent,
        row.querySelector("p + p > [aria-hidden]")?.textContent,
      ].map((text) => (text ?? "").replace(/\s+/g, " ").trim());
      return [`${place} ${name}`, details].filter(Boolean).join(" · ");
    });

/** Opens a name's ⋯, which shows its up, down and "Take off". */
async function open(canvas: Canvas, userEvent: Parameters<NonNullable<Story["play"]>>[0]["userEvent"], name: string) {
  const more = canvas.getByRole("button", { name: `Move or take off ${name}` });
  await userEvent.click(more);
  await expect(more).toHaveAttribute("aria-expanded", "true");
}

/**
 * An open week, as its managers plan it (#343, the owner's M3): one list, in order, each name's place, its details on
 * one line, in words for a screen reader, and "waiting" past the courts' cut; the Maybes on a line under it.
 */
export const OpenWeek: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("4 playing")).toBeVisible();
    await expect(canvas.getByText("· 1 doubles court, of 1 court")).toBeVisible();
    await expect(rows(canvas)).toEqual([
      "1 Jo Bennett · L4 · M · R12",
      "2 Nia Brooks · L3 · F · R1 · singles",
      "3 Alex Morgan · L3 · F · R1",
      "4 Pat Visitor · Guest · R3",
      "5 Ella Grant · L2 · F · R1 · singles · waiting",
      "6 Chris Lee · L2 · R1 · singles · waiting",
    ]);
    await expect(canvas.getByText("Level 4, Male, Rating 12")).toHaveClass("sr-only");
    await expect(canvas.getByText("Level 2, Rating 1, happy to play singles, waiting")).toHaveClass("sr-only");
    await expect(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("listitem")).toHaveTextContent("Sam Morgan");
    // ⋯ shows a name's moves: the top can't go up, the bottom can't go down.
    await expect(canvas.queryByRole("button", { name: "Move Jo Bennett up" })).toBeNull();
    await open(canvas, userEvent, "Jo Bennett");
    await expect(canvas.getByRole("button", { name: "Move Jo Bennett up" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "Move Jo Bennett down" })).toBeEnabled();
    await open(canvas, userEvent, "Chris Lee");
    await expect(canvas.queryByRole("button", { name: "Move Jo Bennett up" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Move Chris Lee down" })).toBeDisabled();
  },
};

/**
 * The handle to drag a name by is for the pointer alone (#343): hidden from a screen reader, and no tab stop, since ⋯
 * does the same by keyboard. The drag library adds neither a role nor a tabindex to it.
 */
export const HandleForThePointer: Story = {
  play: async ({ canvasElement }) => {
    const handles = [...canvasElement.querySelectorAll<HTMLElement>("[data-drag-handle]")];
    await expect(handles).toHaveLength(6);
    await waitFor(() =>
      expect(
        handles.map((handle) => [handle.getAttribute("aria-hidden"), handle.getAttribute("tabindex"), handle.getAttribute("role")]),
      ).toEqual(handles.map(() => ["true", null, null])),
    );
    await expect(getComputedStyle(handles[0]).touchAction).toBe("none");
  },
};

/**
 * Moving someone by ⋯ shows at once, keeps focus on the button, and says where they are: two quick taps take a
 * waiting player into a place, and their ⋯ stays open with them.
 */
export const Moved: Story = {
  play: async ({ canvas, userEvent }) => {
    await open(canvas, userEvent, "Ella Grant");
    await userEvent.click(canvas.getByRole("button", { name: "Move Ella Grant up" }));
    await waitFor(() => expect(rows(canvas)[3]).toBe("4 Ella Grant · L2 · F · R1 · singles"));
    await expect(canvas.getByRole("button", { name: "Move Ella Grant up" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Move Ella Grant up" }));
    await waitFor(() => expect(rows(canvas)[2]).toBe("3 Ella Grant · L2 · F · R1 · singles"));
    await expect(canvas.getByRole("button", { name: "Move Ella Grant up" })).toHaveFocus();
    await expect(rows(canvas)[4]).toBe("5 Pat Visitor · Guest · R3 · waiting");
    await expect(canvas.getByRole("status")).toHaveTextContent("Ella Grant moved up to place 3, playing.");
  },
};

/**
 * With singles allowed and two courts, two left over get the second court for singles when two or more on the list
 * ticked it, wherever they are (the owner, 2026-12-03, #120): a move doesn't change who plays.
 */
export const SinglesCourt: Story = {
  args: { courts: 2, ins: [NIA, ELLA, JO, ALEX, PAT, SAM], maybes: [] },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("6 playing")).toBeVisible();
    await expect(canvas.getByText("· 1 doubles court and a singles court, of 2 courts")).toBeVisible();
    await expect(canvas.queryByText("waiting")).toBeNull();
    await open(canvas, userEvent, "Nia Brooks");
    await userEvent.click(canvas.getByRole("button", { name: "Move Nia Brooks down" }));
    await waitFor(() => expect(rows(canvas)[1]).toBe("2 Nia Brooks · L3 · F · R1 · singles"));
    await expect(canvas.getByRole("status")).toHaveTextContent("Nia Brooks moved down to place 2, playing.");
  },
};

/** One tick isn't enough for a singles court: with only Nia ticking, the two left over wait for a fourth. */
export const OneTick: Story = {
  args: { courts: 2, ins: [NIA, JO, ALEX, PAT, SAM, { ...ELLA, happyToPlaySingles: false }], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("4 playing")).toBeVisible();
    await expect(rows(canvas).slice(4)).toEqual(["5 Sam Morgan · No level · R1 · waiting", "6 Ella Grant · L2 · F · R1 · waiting"]);
  },
};

/** One sheet takes anyone off, which each name's ⋯ opens with theirs; a guest just comes off. */
export const TakeOff: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await open(canvas, userEvent, "Pat Visitor");
    await userEvent.click(canvas.getByRole("button", { name: "Take off Pat Visitor" }));
    const pat = page.getByRole("dialog", { name: "Take Pat Visitor off the list?" });
    await expect(pat).toHaveTextContent("Pat Visitor comes off this week's list.");
    await expect(within(pat).getByRole("button", { name: "Take off the list" })).toBeVisible();
  },
};

/** A Maybe has no place to move, so its own button on the Maybes' line takes them off. */
export const TakeOffAMaybe: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("button", { name: "Take off Sam Morgan" }));
    const sam = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Take Sam Morgan off the list?" });
    await expect(sam).toHaveTextContent("They can reply again, and go to the end.");
  },
};

/**
 * On the night its managers still take anyone off (#120), but replies are closed: a Player taken off can't reply again,
 * so the sheet says only a manager can put them back (#344 review).
 */
export const TakeOffUnderWay: Story = {
  args: { over: true },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await open(canvas, userEvent, "Alex Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Take off Alex Morgan" }));
    const alex = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Take Alex Morgan off the list?" });
    await expect(alex).toHaveTextContent(
      "Alex Morgan comes off this week's list, with no reply. Replies are closed, so only a manager can put them back.",
    );
    await expect(alex).not.toHaveTextContent(/reply again/);
  },
};

/** A week played, for women only: the list as it was, nothing to move or drag, and Sam's gender marked as not set. */
export const Played: Story = {
  args: {
    courts: 2,
    singles: "None",
    ins: [ALEX, NIA, ELLA, { ...SAM, details: { ...SAM.details!, genderUnset: true } }],
    maybes: [],
    editable: false,
    over: true,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryAllByRole("button")).toEqual([]);
    await expect(canvasElement.querySelector("[data-drag-handle]")).toBeNull();
    await expect(rows(canvas)[3]).toBe("4 Sam Morgan Gender not set · No level · R1");
  },
};

/**
 * Once the draw's made (#16), its places are the top of the list, and the list says moving someone out of them
 * changes the draw: before, in words, and as it happens, aloud. A move across the line hands that place on.
 */
export const WithADraw: Story = {
  args: { drawn: { places: 4, doublesCourts: 1, singlesCourts: 0 } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("· in the draw, on 1 doubles court")).toBeVisible();
    await expect(
      canvas.getByText("The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round."),
    ).toBeVisible();
    await open(canvas, userEvent, "Pat Visitor");
    await userEvent.click(canvas.getByRole("button", { name: "Move Pat Visitor down" }));
    await waitFor(() => expect(rows(canvas)[4]).toBe("5 Pat Visitor · Guest · R3 · waiting"));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Pat Visitor moved down to place 5, waiting. Ella Grant takes their place in the draw.",
    );
    await expect(canvas.getByRole("button", { name: "Move Pat Visitor down" })).toHaveFocus();
    await open(canvas, userEvent, "Chris Lee");
    await userEvent.click(canvas.getByRole("button", { name: "Move Chris Lee up" }));
    await waitFor(() => expect(rows(canvas)[4]).toBe("5 Chris Lee · L2 · R1 · singles · waiting"));
    await expect(canvas.getByRole("status")).toHaveTextContent("Chris Lee moved up to place 5, waiting.");
  },
};

/** After someone left with nobody waiting (#16): all seven play by the draw of eight, and it says a place is empty. */
export const DrawnWithAnEmptyPlace: Story = {
  args: {
    courts: 2,
    ins: [JO, NIA, ALEX, CHRIS, ELLA, PAT, guest(8, "Robin Fairway", 2)],
    drawn: { places: 8, doublesCourts: 2, singlesCourts: 0 },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("7 playing")).toBeVisible();
    await expect(canvas.getByText("· in the draw, on 2 doubles courts, a place empty")).toBeVisible();
    await expect(canvas.queryByText("waiting")).toBeNull();
  },
};

/** Long names wrap in their row, and nothing runs off a phone. */
export const LongNames: Story = {
  args: {
    ins: [{ ...JO, name: "Bartholomew Featherstonehaugh-Cholmondeley" }, NIA, ALEX, { ...PAT, name: "Wilhelmina Fotheringay-Phipps" }],
    maybes: [{ ...SAM, name: "Maximilian Ravenscroft-Wolstenholme" }],
  },
  play: async ({ canvasElement }) => {
    const page = canvasElement.ownerDocument.documentElement;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

/**
 * A week that's off, for its managers (#347 review): its list is kept for its coming back, in order, but nobody plays,
 * so nobody's marked waiting either, as the pills above say ("6 on the list").
 */
export const Off: Story = {
  args: { editable: false, off: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("6 in")).toBeVisible();
    await expect(canvas.getByText("· it's off, so nobody plays")).toBeVisible();
    await expect(canvas.queryByText(/playing/)).toBeNull();
    await expect(canvas.queryByText("waiting")).toBeNull();
    await expect(rows(canvas)[5]).toBe("6 Chris Lee · L2 · R1 · singles");
  },
};

/** Nobody's in yet. */
export const Empty: Story = {
  args: { ins: [], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nobody's in yet.")).toBeVisible();
  },
};
