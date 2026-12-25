import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ComponentProps, ReactNode } from "react";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import type { CourtClash } from "@/lib/social";
import { SocialNotice } from "@/app/(app)/manage/socials/[socialId]/notices";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { SocialForm } from "./social-form";
import { CLUB_COURTS, courtsOf } from "./social-story-data";

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";
/** How much a Social's games count toward ratings: offered only while it keeps scores. */
const RATING_WEIGHT = "How much its games count toward ratings";
/** A new Social's: each story names its own, since the form's props differ by mode. */
const CREATE = { mode: "create", clubId: "00000000-0000-4000-8000-000000000001", clubCourts: CLUB_COURTS } as const;

const meta = {
  title: "Forms/SocialForm",
  component: SocialForm,
  args: CREATE,
} satisfies Meta<typeof SocialForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The courts the form sends, by number, in order: the hidden `courtIds`. */
const sent = (form: HTMLElement): (number | undefined)[] =>
  [...form.querySelectorAll<HTMLInputElement>('input[name="courtIds"]')].map(
    (input) => CLUB_COURTS.find((court) => court.id === input.value)?.number,
  );

/** The picked courts, top court first, as the list shows them. */
const picked = (canvas: HTMLElement): string[] =>
  within(within(canvas).getByRole("list", { name: "Picked, the top court first" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

/** A new social: every setting, and the club's courts to pick from, with what a week makes. */
export const New: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: CREATE,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByLabelText("Day")).toHaveValue("");
    await expect(canvas.getByRole("radio", { name: "No singles" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Anyone" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: /Keep scores/ })).not.toBeChecked();
    await expect(canvas.queryByRole("group", { name: RATING_WEIGHT })).toBeNull();
    // Round 1's start is only for the river.
    await expect(canvas.queryByRole("group", { name: "Round 1" })).toBeNull();
    // No court picked yet; a closed one can be, its days beside it.
    await expect(canvas.queryByRole("list", { name: "Picked, the top court first" })).toBeNull();
    await expect(canvas.getByRole("checkbox", { name: "Court 6 · Astro" })).toBeEnabled();
    await expect(canvas.getByRole("checkbox", { name: "Court 6 · Astro" })).toHaveAccessibleDescription("Closed 14–20 December");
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

/** A club with no courts yet: the form says its managers add them on Manage. */
export const NoCourts: Story = {
  args: { ...CREATE, clubCourts: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/This club has no courts yet. Its managers add them on Manage/)).toBeVisible();
    await expect(canvas.queryByRole("checkbox", { name: /^Court/ })).toBeNull();
  },
};

/** Friday Mornings' settings, as its manager changes them. */
const FRIDAY_MORNINGS: Extract<ComponentProps<typeof SocialForm>, { mode: "edit" }>["social"] = {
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
  invitationOnly: false,
  keepScores: true,
  ratingWeight: "Full",
  drawsUseSocialRating: false,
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
    const weight = canvas.getByRole("group", { name: RATING_WEIGHT });
    await expect(within(weight).getByRole("radio", { name: "In full" })).toBeChecked();
    await expect(weight).toHaveAccessibleDescription("As much as a league game. A change reaches its past games too.");
    await expect(canvas.getByRole("button", { name: "Save the settings" })).toBeVisible();
  },
};

/**
 * The usual courts in order: the first is the top court. Moved, they keep the order they're given, and a court picked
 * after that goes last; focus stays on the button moved, or its other one at the top.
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
 * A usual court that's closed for some days: it stays picked, with its days beside it and a heads-up that it's still
 * played on, and the summary counts it.
 */
export const ClosedCourt: Story = {
  args: { mode: "edit", clubCourts: CLUB_COURTS, socialId: SOCIAL_ID, social: { ...FRIDAY_MORNINGS, courts: courtsOf(3, 6) } },
  play: async ({ canvas, canvasElement }) => {
    await expect(picked(canvasElement)).toEqual(["Court 3 · Astro · Lights", "Court 6 · AstroClosed 14–20 December"]);
    await expect(canvas.getByRole("checkbox", { name: "Court 6 · Astro" })).toBeChecked();
    await expect(canvas.getByText("Heads-up: a closed court you keep picked is still played on.")).toBeVisible();
    await expect(sent(canvasElement)).toEqual([3, 6]);
    await expect(canvas.getByText(/on 2 courts, for up to 8 players/)).toBeVisible();
  },
};

/** A court another Social of the Club has at the same time, by its number. */
const clash = (number: number, socialName: string): CourtClash => ({
  courtId: courtsOf(number)[0].id,
  socialName,
});

/**
 * Usual courts other Socials have on Friday mornings too: a heads-up beside each picked, naming them, that follows
 * the picks before they're saved, and stops none.
 */
export const ClashingCourt: Story = {
  args: {
    mode: "edit",
    clubCourts: CLUB_COURTS,
    courtClashes: [clash(2, "Friday Juniors"), clash(5, "Friday Juniors"), clash(5, "Cardio Tennis")],
    socialId: SOCIAL_ID,
    social: FRIDAY_MORNINGS,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("checkbox", { name: "Court 1 · Acrylic · Lights" })).not.toHaveAccessibleDescription();
    await expect(canvas.getByRole("checkbox", { name: "Court 2 · Acrylic · Lights" })).toHaveAccessibleDescription(
      "Heads-up: Friday Juniors has Court 2 then too.",
    );
    // Court 5 says nothing until it's picked, then names both.
    await expect(canvas.getByRole("checkbox", { name: "Court 5 · Astro" })).not.toHaveAccessibleDescription();
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 5 · Astro" }));
    await expect(canvas.getByText("Heads-up: Friday Juniors and Cardio Tennis have Court 5 then too.")).toBeVisible();
    // Unpicked, court 2's goes.
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 2 · Acrylic · Lights" }));
    await expect(canvas.queryByText(/Court 2 then too/)).toBeNull();
    await expect(sent(canvasElement)).toEqual([1, 5]);
    await expect(canvas.getByRole("button", { name: "Save the settings" })).toBeEnabled();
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
    // Court 6's closure is a later week's.
    await expect(canvas.getByRole("checkbox", { name: "Court 6 · Astro" })).not.toHaveAccessibleDescription();
    await userEvent.click(canvas.getByRole("button", { name: "Save this week" }));
    await canvas.findByText("That didn't save");
    await expect(canvas.getByLabelText("Starts")).toHaveAccessibleDescription("That time has gone already. Pick one still to come.");
  },
};

/**
 * A week on a court that's closed that day: a heads-up beside it, and the week still plays on it. Its manager picks
 * another instead, and the heads-up goes.
 */
export const WeekWithAClosedCourt: Story = {
  args: {
    mode: "week",
    clubCourts: CLUB_COURTS,
    socialId: SOCIAL_ID,
    date: "2026-12-17",
    week: {
      startTime: "19:00:00",
      endTime: "20:00:00",
      courts: courtsOf(3, 6),
      format: "FullRedraw",
      riverStart: null,
      singles: "Allowed",
      note: null,
    },
    roundMinutes: 30,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const heads = "Heads-up: a closed court you keep picked is still played on.";
    await expect(canvas.getByRole("checkbox", { name: "Court 6 · Astro" })).toHaveAccessibleDescription("Closed 14–20 December");
    await expect(canvas.getByText(heads)).toBeVisible();
    await expect(canvas.getByText(/on 2 courts, for up to 8 players/)).toBeVisible();
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 6 · Astro" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 4 · Astro · Lights" }));
    await expect(sent(canvasElement)).toEqual([3, 4]);
    await expect(canvas.queryByText(heads)).toBeNull();
  },
};

/**
 * A week on a court another Social has that evening: a heads-up beside it, naming it. Unpicked, it goes; picked again,
 * it's back.
 */
export const WeekWithAClashingCourt: Story = {
  args: {
    mode: "week",
    clubCourts: CLUB_COURTS,
    courtClashes: [clash(4, "Thursday Juniors")],
    socialId: SOCIAL_ID,
    date: "2026-11-26",
    week: {
      startTime: "19:00:00",
      endTime: "21:00:00",
      courts: courtsOf(3, 4),
      format: "FullRedraw",
      riverStart: null,
      singles: "Allowed",
      note: null,
    },
    roundMinutes: 30,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const heads = "Heads-up: Thursday Juniors has Court 4 then too.";
    const four = canvas.getByRole("checkbox", { name: "Court 4 · Astro · Lights" });
    await expect(four).toHaveAccessibleDescription(heads);
    await userEvent.click(four);
    await expect(canvas.queryByText(heads)).toBeNull();
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 5 · Astro" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Court 4 · Astro · Lights" }));
    await expect(sent(canvasElement)).toEqual([3, 4, 5]);
    await expect(canvas.getByText(heads)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Save this week" })).toBeEnabled();
  },
};

/*
 * The real `createSocial`, `updateSocial` and `updateSocialWeek` (ADR-0042), with the API's reply scripted. Saved,
 * they land on the Social's page or the week's, so these render what those pages say. Refused, the form says why, and
 * keeps what was typed.
 */
const SAVE_SETTINGS = "PUT /socials/{socialId}";
const SAVE_WEEK = "PUT /socials/{socialId}/sessions/{date}";
const SOCIAL_PAGE = `/manage/socials/${SOCIAL_ID}`;

type Play = Parameters<NonNullable<Story["play"]>>[0];

/** Where the action landed, as the Social's page and the week's read the redirect's query. */
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  if (typeof landed !== "string") return null;
  const query = Object.fromEntries(new URL(landed, "http://localhost").searchParams);
  return (
    <div role="region" aria-label="Where it landed">
      <SocialNotice
        query={query}
        social={{
          name: "Thursday Club Night",
          weekday: "Thursday",
          firstDate: "2026-11-26",
          endedAt: null,
          runsClub: true,
          invitationOnly: false,
        }}
      />
      <WeekNotice query={query} ins={[]} />
    </div>
  );
}

/** The form, with what's said where a write lands. */
const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialForm {...args} />
  </div>
);

/** Where it landed says this, and the whole app was refreshed. */
async function landedOn(canvas: Play["canvas"], url: string, says: RegExp): Promise<void> {
  await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(says);
  await expect(redirect).toHaveBeenCalledWith(url);
  await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
}

/** Created: its page, by the id the API gave it, says when it starts. */
export const Created: Story = {
  args: CREATE,
  render: landing,
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/socials": { status: 201, body: { id: SOCIAL_ID } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Thursday Club Night");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Thursday");
    await userEvent.click(canvas.getByRole("button", { name: "Create social" }));
    await landedOn(
      canvas,
      `${SOCIAL_PAGE}?notice=social.created`,
      /^All set! Thursday Club Night runs every Thursday\. Its first week, 26 Nov 2026, is open for replies now\.$/,
    );
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/socials", {
      params: { path: { clubId: CREATE.clubId } },
      body: expect.objectContaining({ name: "Thursday Club Night", weekday: "Thursday" }),
    });
  },
};

/** A new social keeping scores: its games count half toward ratings unless its manager picks otherwise, and that's sent. */
export const CreatedWithScores: Story = {
  args: CREATE,
  render: landing,
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/socials": { status: 201, body: { id: SOCIAL_ID } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Thursday Club Night");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Thursday");
    await userEvent.click(canvas.getByRole("checkbox", { name: /Keep scores/ }));
    const weight = canvas.getByRole("group", { name: RATING_WEIGHT });
    await expect(within(weight).getByRole("radio", { name: "Half" })).toBeChecked();
    // No past games to reach yet.
    await expect(weight).toHaveAccessibleDescription("Half as much as a league game, since social games are shorter.");
    await userEvent.click(canvas.getByRole("button", { name: "Create social" }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.created`, /^All set!/);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/socials", {
      params: { path: { clubId: CREATE.clubId } },
      body: expect.objectContaining({ keepScores: true, ratingWeight: "Half" }),
    });
  },
};

/** Its settings saved: back to its page, which says which weeks follow them. */
export const SettingsSaved: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save the settings" }));
    await landedOn(
      canvas,
      `${SOCIAL_PAGE}?notice=social.saved`,
      /^Got it! The weeks still to come follow the new settings, except what a week changed for itself\.$/,
    );
  },
};

/**
 * Scores turned off hide how much the games count, and the form keeps it: turned back on, it's as it was, and turned off
 * and saved, it's sent as it was, for when scores are kept again.
 */
export const RatingWeightKept: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    const keepScores = canvas.getByRole("checkbox", { name: /Keep scores/ });
    await userEvent.click(keepScores);
    await expect(canvas.queryByRole("group", { name: RATING_WEIGHT })).toBeNull();
    await userEvent.click(keepScores);
    await expect(within(canvas.getByRole("group", { name: RATING_WEIGHT })).getByRole("radio", { name: "In full" })).toBeChecked();
    await userEvent.click(keepScores);
    await userEvent.click(canvas.getByRole("button", { name: "Save the settings" }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ keepScores: false, ratingWeight: "Full" }),
    });
  },
};

/**
 * Its draws switched to its own ratings: off to start, and sent once ticked, hidden and kept while the social keeps no
 * scores.
 */
export const DrawnByItsOwnRatings: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    /** The switch for drawing by the Social's own ratings; null where it isn't offered. */
    const own = (): HTMLElement | null => canvas.queryByRole("checkbox", { name: /Draw by this social's own ratings/ });
    await expect(own()).not.toBeChecked();
    await userEvent.click(own()!);
    const keepScores = canvas.getByRole("checkbox", { name: /Keep scores/ });
    await userEvent.click(keepScores);
    await expect(own()).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Save the settings" }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ keepScores: false, drawsUseSocialRating: true }),
    });
  },
};

/** Turned invitation only: the form says who comes off the weeks to come, and it's sent. */
export const InvitationOnlyTurnedOn: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    const invitationOnly = canvas.getByRole("checkbox", { name: /Invitation only/ });
    await expect(invitationOnly).not.toBeChecked();
    await expect(canvas.queryByText("Anyone not invited comes off the weeks still to come.")).toBeNull();
    await userEvent.click(invitationOnly);
    await expect(canvas.getByText("Anyone not invited comes off the weeks still to come.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Save the settings" }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ invitationOnly: true }),
    });
  },
};

/** Invitation only already: it shows ticked, with no warning, since nobody comes off by saving it. */
export const InvitationOnlySettings: Story = {
  args: { ...Settings.args, social: { ...FRIDAY_MORNINGS, invitationOnly: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("checkbox", { name: /Invitation only/ })).toBeChecked();
    await expect(canvas.queryByText("Anyone not invited comes off the weeks still to come.")).toBeNull();
  },
};

/** One week saved: back to the week's page, which says so. */
export const WeekSaved: Story = {
  args: Week.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_WEEK]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save this week" }));
    await landedOn(
      canvas,
      `${SOCIAL_PAGE}/weeks/2026-11-26?notice=week.saved`,
      /^Got it! This week's changes are saved\. The list's places follow its courts\.$/,
    );
  },
};

/** The Social is gone: a lost race, back to its page, refreshed, saying nothing. */
export const SettingsGone: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save the settings" }));
    await landedOn(canvas, SOCIAL_PAGE, /^$/);
  },
};

/** A refusal the form shows on top, with nothing refreshed, and what was typed as it was. */
const refusedInTheForm = (
  args: Story["args"],
  [field, typed]: [label: string, typed: string],
  press: string,
  script: ApiScript,
  says: RegExp,
): Story => ({
  args,
  beforeEach: () => scriptApi(script),
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByLabelText(field));
    await userEvent.type(canvas.getByLabelText(field), typed);
    await userEvent.click(canvas.getByRole("button", { name: press }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(canvas.getByLabelText(field)).toHaveValue(typed);
    await expect(redirect).not.toHaveBeenCalled();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** The Social ended meanwhile: the API's type has words of its own. */
export const SettingsOfAnEndedSocial = refusedInTheForm(
  Settings.args,
  ["Name", "Friday Evenings"],
  "Save the settings",
  { [SAVE_SETTINGS]: { status: 409, body: { type: "social-ended" } } },
  /^That didn't saveThis social has ended, so nothing about it changes now\.$/,
);

export const WeekStarted = refusedInTheForm(
  Week.args,
  ["Note for this week (optional)", "Bring a jumper."],
  "Save this week",
  { [SAVE_WEEK]: { status: 409, body: { type: "session-started" } } },
  /^That didn't saveThis week has started, so it stays as it is now\.$/,
);

/** Refused by a type the form has no words for: things moved. */
export const WeekChanged = refusedInTheForm(
  Week.args,
  ["Note for this week (optional)", "Bring a jumper."],
  "Save this week",
  { [SAVE_WEEK]: { status: 409, body: { type: "something-new" } } },
  /^That didn't saveThings moved while you were looking\. Have a look and try again\.$/,
);

/** A 400 with no messages of the API's own (a value it couldn't bind): the form says to reload it. */
export const NotOffered = refusedInTheForm(
  Settings.args,
  ["Name", "Friday Evenings"],
  "Save the settings",
  { [SAVE_SETTINGS]: { status: 400, body: { title: "Bad Request", status: 400 } } },
  /^That didn't saveSome of the choices weren't ones this form offers\. Reload and try again\.$/,
);
