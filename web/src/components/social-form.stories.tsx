import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
import { SocialForm, type SocialSettings } from "./social-form";
import { CLUB_COURTS, OUT_OF_DATE_COURTS, courtsOf } from "./social-story-data";

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";
/** A new Social's: each story names its own, since the form's props differ by mode. */
const CREATE = { mode: "create", clubId: "00000000-0000-4000-8000-000000000001", clubCourts: CLUB_COURTS } as const;

const meta = {
  title: "Forms/SocialForm",
  component: SocialForm,
  args: CREATE,
} satisfies Meta<typeof SocialForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The courts the form sends (#352), by number, in order: the hidden `courtIds`. */
const sent = (form: HTMLElement) =>
  [...form.querySelectorAll<HTMLInputElement>('input[name="courtIds"]')].map(
    (input) => CLUB_COURTS.find((court) => court.id === input.value)?.number,
  );

/** The picked courts, top court first, as the list shows them. */
const picked = (canvas: HTMLElement) =>
  within(within(canvas).getByRole("list", { name: "Picked, the top court first" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

/** A new social (#15): every setting #15 lists, and the club's courts to pick from (#352), with what a week makes. */
export const New: Story = {
  args: CREATE,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByLabelText("Day")).toHaveValue("");
    await expect(canvas.getByRole("radio", { name: "No singles" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Anyone" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: /Keep scores/ })).not.toBeChecked();
    // Round 1's start is only for the river.
    await expect(canvas.queryByRole("group", { name: "Round 1" })).toBeNull();
    // No court picked yet; a closed one can't be.
    await expect(canvas.queryByRole("list", { name: "Picked, the top court first" })).toBeNull();
    await expect(canvas.getByRole("checkbox", { name: /^Court 6 · Astro/ })).toBeDisabled();
    // Picked, they go in number order.
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 4 · Astro · Lights" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 3 · Astro · Lights" }));
    await expect(sent(canvasElement)).toEqual([3, 4]);
    await expect(canvas.getByText(/4 rounds of 30 minutes, on 2 courts, for up to 8 players/)).toBeVisible();
  },
};

/** Up and down the river asks how round 1 is drawn; singles only halves the places. */
export const River: Story = {
  args: CREATE,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 1 · Acrylic · Lights" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 2 · Acrylic · Lights" }));
    await userEvent.selectOptions(canvas.getByLabelText("How the games are drawn"), "UpAndDownTheRiver");
    await expect(canvas.getByLabelText("How the games are drawn")).toHaveAccessibleDescription(/winners go up a court/);
    await expect(canvas.getByRole("radio", { name: "By level" })).toBeChecked();
    await userEvent.click(canvas.getByText("At random"));
    await expect(canvas.getByRole("group", { name: "Round 1" })).toHaveAccessibleDescription("Anyone can start on any court.");
    await userEvent.click(canvas.getByText("Singles only"));
    await expect(canvas.getByText(/on 2 courts, for up to 4 players/)).toBeVisible();
    await userEvent.click(canvas.getByText("Women"));
    await expect(canvas.getByRole("group", { name: "For" })).toHaveAccessibleDescription(/whose gender isn't set can still reply/);
  },
};

/** The API refused it: its messages sit beside the fields they name, with a summary on top. */
export const Refused: Story = {
  args: CREATE,
  beforeEach: () =>
    scriptApi({
      "POST /clubs/{clubId}/socials": {
        status: 400,
        body: {
          errors: {
            roundMinutes: ["A round can't be longer than the social."],
            courtIds: ["Pick a court at least."],
            maxLevel: ["The top of the level range can't be below its bottom."],
          },
        },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Thursday Club Night");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Thursday");
    await userEvent.click(canvas.getByRole("button", { name: "Create social" }));
    await canvas.findByText("That social wasn't created");
    await expect(canvas.getByLabelText("Round (minutes)")).toHaveAccessibleDescription(/A round can't be longer than the social./);
    await expect(canvas.getByRole("group", { name: "Courts" })).toHaveAccessibleDescription(/Pick a court at least./);
    // Nothing typed is lost.
    await expect(canvas.getByLabelText("Name")).toHaveValue("Thursday Club Night");
  },
};

/** A club with no courts yet (#352): the form says its managers add them on Manage. */
export const NoCourts: Story = {
  args: { ...CREATE, clubCourts: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/This club has no courts yet. Its managers add them on Manage/)).toBeVisible();
    await expect(canvas.queryByRole("checkbox", { name: /^Court/ })).toBeNull();
  },
};

/** Friday Mornings' settings, as its manager changes them. */
const FRIDAY_MORNINGS: SocialSettings = {
  name: "Friday Mornings",
  weekday: "Friday",
  startTime: "10:00:00",
  endTime: "12:00:00",
  roundMinutes: 20,
  courts: courtsOf(1, 2),
  format: "UpAndDownTheRiver",
  riverStart: "ByLevel",
  singles: "None",
  minLevel: 2,
  maxLevel: 4,
  gender: "Female",
  keepScores: true,
};

/** Changing a social: its settings as they are, and no day to pick, since it stays. */
export const Settings: Story = {
  args: { mode: "edit", clubCourts: CLUB_COURTS, socialId: SOCIAL_ID, social: FRIDAY_MORNINGS },
  play: async ({ canvas }) => {
    await expect(canvas.queryByLabelText("Day")).toBeNull();
    await expect(canvas.getByLabelText("From level")).toHaveValue("2");
    await expect(canvas.getByLabelText("To level")).toHaveValue("4");
    await expect(canvas.getByRole("radio", { name: "Women" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: /Keep scores/ })).toBeChecked();
    await expect(canvas.getByRole("button", { name: "Save the settings" })).toBeVisible();
  },
};

/**
 * The usual courts in order (#352): the first is the top court. Moved, they keep the order they're given, and a court
 * picked after that goes last; focus stays on the button moved, or its other one at the top.
 */
export const CourtOrder: Story = {
  args: { mode: "edit", clubCourts: CLUB_COURTS, socialId: SOCIAL_ID, social: FRIDAY_MORNINGS },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("group", { name: "Courts" })).toHaveAccessibleDescription(
      /^Played in this order: the first is the top court/,
    );
    await expect(picked(canvasElement)).toEqual(["Court 1 · Acrylic · Lights", "Court 2 · Acrylic · Lights"]);
    await expect(canvas.getByRole("button", { name: "Move Court 1 up" })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "Move Court 2 up" }));
    await expect(picked(canvasElement)).toEqual(["Court 2 · Acrylic · Lights", "Court 1 · Acrylic · Lights"]);
    await expect(canvas.getByRole("button", { name: "Move Court 2 down" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 5 · Astro" }));
    await expect(sent(canvasElement)).toEqual([2, 1, 5]);
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 1 · Acrylic · Lights" }));
    await expect(sent(canvasElement)).toEqual([2, 5]);
    await expect(canvas.getByText(/on 2 courts, for up to 8 players/)).toBeVisible();
  },
};

/**
 * A usual court closed since it was picked (#352): it stays, marked closed, and the weeks still to start play without
 * it, so the summary counts the rest.
 */
export const ClosedCourt: Story = {
  args: { mode: "edit", clubCourts: CLUB_COURTS, socialId: SOCIAL_ID, social: { ...FRIDAY_MORNINGS, courts: courtsOf(3, 6) } },
  play: async ({ canvas, canvasElement }) => {
    await expect(picked(canvasElement)).toEqual([
      "Court 3 · Astro · Lights",
      "Court 6 · AstroClosed. A closed court stays picked, and weeks still to start play without it until it's open again.",
    ]);
    await expect(canvas.getByRole("checkbox", { name: /^Court 6 · Astro/ })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: /^Court 6 · Astro/ })).toBeEnabled();
    await expect(sent(canvasElement)).toEqual([3, 6]);
    await expect(canvas.getByText(/on 1 court, for up to 4 players/)).toBeVisible();
  },
};

/** One week: its times, courts, draw and singles, and a note, for that week alone; a start gone already is refused. */
export const Week: Story = {
  args: {
    mode: "week",
    clubCourts: CLUB_COURTS,
    socialId: SOCIAL_ID,
    date: "2026-11-26",
    week: {
      startTime: "19:00:00",
      endTime: "21:00:00",
      courts: courtsOf(3),
      format: "FullRedraw",
      riverStart: null,
      singles: "Allowed",
      note: "Just court 3 this week: the juniors have the rest.",
    },
    roundMinutes: 30,
  },
  beforeEach: () =>
    scriptApi({
      "PUT /socials/{socialId}/sessions/{date}": {
        status: 400,
        body: { errors: { startTime: ["That time has gone already. Pick one still to come."] } },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByLabelText("Name")).toBeNull();
    await expect(canvas.getByLabelText("Note for this week (optional)")).toHaveValue("Just court 3 this week: the juniors have the rest.");
    await expect(canvas.getByText(/4 rounds of 30 minutes, on 1 court, for up to 4 players/)).toHaveTextContent(/^This week:/);
    await userEvent.click(canvas.getByRole("button", { name: "Save this week" }));
    await canvas.findByText("That didn't save");
    await expect(canvas.getByLabelText("Starts")).toHaveAccessibleDescription("That time has gone already. Pick one still to come.");
  },
};

/** A week with a court closed before it started (#352): it plays without it, and its manager can pick another. */
export const WeekWithAClosedCourt: Story = {
  args: {
    mode: "week",
    clubCourts: CLUB_COURTS,
    socialId: SOCIAL_ID,
    date: "2026-12-17",
    week: {
      startTime: "19:00:00",
      endTime: "20:00:00",
      courts: OUT_OF_DATE_COURTS,
      format: "FullRedraw",
      riverStart: null,
      singles: "Allowed",
      note: null,
    },
    roundMinutes: 30,
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(/^This week plays without a closed court/)).toBeVisible();
    await expect(canvas.getByText(/on 1 court, for up to 4 players/)).toBeVisible();
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 4 · Astro · Lights" }));
    await expect(canvas.getByText(/on 2 courts, for up to 8 players/)).toBeVisible();
  },
};
