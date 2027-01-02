import { levelRangeWords } from "@/words/levels";
import { socialCourtWords } from "@/words/social-courts";
import { THINGS_MOVED, NOT_OFFERED } from "@/words/writes";
import { SOCIAL_ENDED } from "@/words/social-ended";
import { socialFormModeWords, socialFormWords } from "@/words/social-form";
import { ratingWeightWords, riverStartWords, singlesWords } from "@/words/social-options";
import { socialWeekNotices } from "@/words/social-week-notices";
import { courtName, courtWords } from "@/words/courts";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ComponentProps, ReactNode } from "react";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
import { describeCourt, type CourtClash } from "@/lib/social";
import { SocialNotice } from "@/app/(app)/manage/socials/[socialId]/notices";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { SocialForm } from "./social-form";
import { CLUB_COURTS, courtsOf } from "./social-story-data";

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";
const RATING_WEIGHT = socialFormWords.ratingWeight;
const CREATE = { mode: "create", clubId: "00000000-0000-4000-8000-000000000001", clubCourts: CLUB_COURTS } as const;

const meta = {
  title: "Forms/SocialForm",
  component: SocialForm,
  args: CREATE,
} satisfies Meta<typeof SocialForm>;
export default meta;
type Story = StoryObj<typeof meta>;

const sent = (form: HTMLElement): (number | undefined)[] =>
  [...form.querySelectorAll<HTMLInputElement>('input[name="courtIds"]')].map(
    (input) => CLUB_COURTS.find((court) => court.id === input.value)?.number,
  );

const picked = (canvas: HTMLElement): string[] =>
  within(within(canvas).getByRole("list", { name: courtWords.picker.picked }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

export const New: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: CREATE,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByLabelText("Day")).toHaveValue("");
    await expect(canvas.getByRole("radio", { name: singlesWords.None.label })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Anyone" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.keepScores) })).not.toBeChecked();
    await expect(canvas.queryByRole("group", { name: RATING_WEIGHT })).toBeNull();
    // Round 1's start is only for the river.
    await expect(canvas.queryByRole("group", { name: socialFormWords.riverStart })).toBeNull();
    // No court picked yet; a closed one can be, its days beside it.
    await expect(canvas.queryByRole("list", { name: courtWords.picker.picked })).toBeNull();
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[5]) })).toBeEnabled();
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[5]) })).toHaveAccessibleDescription(
      courtWords.closed("14–20 December"),
    );
    // Picked, they go in number order.
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[3]) }));
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[2]) }));
    await expect(sent(canvasElement)).toEqual([3, 4]);
    await expect(canvas.getByText(/4 rounds of 30 minutes, on 2 courts, for up to 8 players/)).toBeVisible();
  },
};

export const River: Story = {
  args: CREATE,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[0]) }));
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[1]) }));
    await userEvent.selectOptions(canvas.getByLabelText(socialFormWords.format), "UpAndDownTheRiver");
    await expect(canvas.getByLabelText(socialFormWords.format)).toHaveAccessibleDescription(/winners go up a court/);
    await expect(canvas.getByRole("radio", { name: "By level" })).toBeChecked();
    await userEvent.click(canvas.getByText(riverStartWords.AtRandom.label));
    await expect(canvas.getByRole("group", { name: socialFormWords.riverStart })).toHaveAccessibleDescription(
      riverStartWords.AtRandom.rule,
    );
    await userEvent.click(canvas.getByText(singlesWords.Only.label));
    await expect(canvas.getByText(/on 2 courts, for up to 4 players/)).toBeVisible();
    await userEvent.click(canvas.getByText("Women"));
    await expect(canvas.getByRole("group", { name: "For" })).toHaveAccessibleDescription(/whose gender isn't set can still reply/);
  },
};

export const Refused: Story = {
  args: CREATE,
  beforeEach: () =>
    scriptApi({
      "POST /clubs/{clubId}/socials": {
        status: 400,
        body: {
          errors: {},
          codes: {
            roundMinutes: [{ code: "round-longer-than-social" }],
            courtIds: [{ code: "no-courts" }],
            maxLevel: [{ code: "level-range-upside-down" }],
          },
        },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Thursday Club Night");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Thursday");
    await userEvent.click(canvas.getByRole("radio", { name: "Women" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.invitationOnly) }));
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.create.save }));
    await canvas.findByText(socialFormModeWords.create.refused);
    await expect(canvas.getByLabelText(socialFormWords.round)).toHaveAccessibleDescription(/A round can't be longer than the social./);
    await expect(canvas.getByRole("group", { name: courtWords.title })).toHaveAccessibleDescription(/Pick a court at least./);
    await expect(canvas.getByLabelText("Name")).toHaveValue("Thursday Club Night");
    await expect(canvas.getByLabelText("Day")).toHaveValue("Thursday");
    await expect(canvas.getByRole("radio", { name: "Women" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.invitationOnly) })).toBeChecked();
  },
};

export const NoCourts: Story = {
  args: { ...CREATE, clubCourts: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(courtWords.picker.none)).toBeVisible();
    await expect(canvas.queryByRole("checkbox", { name: /^Court/ })).toBeNull();
  },
};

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
  showRatingsToMembers: false,
};

export const Settings: Story = {
  args: { mode: "edit", clubCourts: CLUB_COURTS, socialId: SOCIAL_ID, social: FRIDAY_MORNINGS },
  play: async ({ canvas }) => {
    await expect(canvas.queryByLabelText("Day")).toBeNull();
    await expect(canvas.getByLabelText(levelRangeWords.ends.minLevel)).toHaveValue("2");
    await expect(canvas.getByLabelText(levelRangeWords.ends.maxLevel)).toHaveValue("4");
    await expect(canvas.getByRole("radio", { name: "Women" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.keepScores) })).toBeChecked();
    const weight = canvas.getByRole("group", { name: RATING_WEIGHT });
    await expect(within(weight).getByRole("radio", { name: "In full" })).toBeChecked();
    await expect(weight).toHaveAccessibleDescription(`${ratingWeightWords.Full.rule} ${socialFormWords.pastGames}`);
    await expect(canvas.getByRole("button", { name: socialFormModeWords.edit.save })).toBeVisible();
  },
};

export const CourtOrder: Story = {
  args: { mode: "edit", clubCourts: CLUB_COURTS, socialId: SOCIAL_ID, social: FRIDAY_MORNINGS },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("group", { name: courtWords.title })).toHaveAccessibleDescription(
      /^Played in this order: the first is the top court/,
    );
    await expect(picked(canvasElement)).toEqual([
      `${courtName(1)} · Acrylic · ${courtWords.lights}`,
      `${courtName(2)} · Acrylic · ${courtWords.lights}`,
    ]);
    await expect(canvas.getByRole("button", { name: courtWords.up(1) })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: courtWords.up(2) }));
    await expect(picked(canvasElement)).toEqual([
      `${courtName(2)} · Acrylic · ${courtWords.lights}`,
      `${courtName(1)} · Acrylic · ${courtWords.lights}`,
    ]);
    await expect(canvas.getByRole("button", { name: courtWords.down(2) })).toHaveFocus();
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[4]) }));
    await expect(sent(canvasElement)).toEqual([2, 1, 5]);
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[0]) }));
    await expect(sent(canvasElement)).toEqual([2, 5]);
    await expect(canvas.getByText(/on 2 courts, for up to 8 players/)).toBeVisible();
  },
};

export const ClosedCourt: Story = {
  args: { mode: "edit", clubCourts: CLUB_COURTS, socialId: SOCIAL_ID, social: { ...FRIDAY_MORNINGS, courts: courtsOf(3, 6) } },
  play: async ({ canvas, canvasElement }) => {
    await expect(picked(canvasElement)).toEqual([
      `${courtName(3)} · Astro · ${courtWords.lights}`,
      `${courtName(6)} · Astro${courtWords.closed("14–20 December")}`,
    ]);
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[5]) })).toBeChecked();
    await expect(canvas.getByText(courtWords.picker.closedPicked)).toBeVisible();
    await expect(sent(canvasElement)).toEqual([3, 6]);
    await expect(canvas.getByText(/on 2 courts, for up to 8 players/)).toBeVisible();
  },
};

const clash = (number: number, socialName: string): CourtClash => ({
  courtId: courtsOf(number)[0].id,
  socialName,
});

export const ClashingCourt: Story = {
  args: {
    mode: "edit",
    clubCourts: CLUB_COURTS,
    courtClashes: [clash(2, "Friday Juniors"), clash(5, "Friday Juniors"), clash(5, "Cardio Tennis")],
    socialId: SOCIAL_ID,
    social: FRIDAY_MORNINGS,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[0]) })).not.toHaveAccessibleDescription();
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[1]) })).toHaveAccessibleDescription(
      socialCourtWords.clash({ socials: ["Friday Juniors"], court: 2 }),
    );
    // Court 5 says nothing until it's picked, then names both.
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[4]) })).not.toHaveAccessibleDescription();
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[4]) }));
    await expect(canvas.getByText(socialCourtWords.clash({ socials: ["Friday Juniors", "Cardio Tennis"], court: 5 }))).toBeVisible();
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[1]) }));
    await expect(canvas.queryByText(/Court 2 then too/)).toBeNull();
    await expect(sent(canvasElement)).toEqual([1, 5]);
    await expect(canvas.getByRole("button", { name: socialFormModeWords.edit.save })).toBeEnabled();
  },
};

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
        body: { errors: {}, codes: { startTime: [{ code: "start-time-gone" }] } },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByLabelText("Name")).toBeNull();
    await expect(canvas.getByLabelText(socialFormWords.note)).toHaveValue("Just court 3 this week: the juniors have the rest.");
    await expect(canvas.getByText(/4 rounds of 30 minutes, on 1 court, for up to 4 players/)).toHaveTextContent(/^This week:/);
    // Court 6's closure is a later week's.
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[5]) })).not.toHaveAccessibleDescription();
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.week.save }));
    await canvas.findByText(socialFormModeWords.week.refused);
    await expect(canvas.getByLabelText("Starts")).toHaveAccessibleDescription("That time has gone already. Pick one still to come.");
  },
};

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
    const heads = courtWords.picker.closedPicked;
    await expect(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[5]) })).toHaveAccessibleDescription(
      courtWords.closed("14–20 December"),
    );
    await expect(canvas.getByText(heads)).toBeVisible();
    await expect(canvas.getByText(/on 2 courts, for up to 8 players/)).toBeVisible();
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[5]) }));
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[3]) }));
    await expect(sent(canvasElement)).toEqual([3, 4]);
    await expect(canvas.queryByText(heads)).toBeNull();
  },
};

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
    const heads = socialCourtWords.clash({ socials: ["Thursday Juniors"], court: 4 });
    const four = canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[3]) });
    await expect(four).toHaveAccessibleDescription(heads);
    await userEvent.click(four);
    await expect(canvas.queryByText(heads)).toBeNull();
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[4]) }));
    await userEvent.click(canvas.getByRole("checkbox", { name: describeCourt(CLUB_COURTS[3]) }));
    await expect(sent(canvasElement)).toEqual([3, 4, 5]);
    await expect(canvas.getByText(heads)).toBeVisible();
    await expect(canvas.getByRole("button", { name: socialFormModeWords.week.save })).toBeEnabled();
  },
};

const SAVE_SETTINGS = "PUT /socials/{socialId}";
const SAVE_WEEK = "PUT /socials/{socialId}/sessions/{date}";
const SOCIAL_PAGE = `/manage/socials/${SOCIAL_ID}`;

type Play = Parameters<NonNullable<Story["play"]>>[0];

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  if (typeof landed !== "string") return null;
  const query = queryOf(landed);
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

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialForm {...args} />
  </div>
);

async function landedOn(canvas: Play["canvas"], url: string, says: string | RegExp): Promise<void> {
  await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(says);
  await expect(redirect).toHaveBeenCalledWith(url);
  await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
}

export const Created: Story = {
  args: CREATE,
  render: landing,
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/socials": { status: 201, body: { id: SOCIAL_ID } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Thursday Club Night");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Thursday");
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.create.save }));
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

export const CreatedWithScores: Story = {
  args: CREATE,
  render: landing,
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/socials": { status: 201, body: { id: SOCIAL_ID } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Thursday Club Night");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Thursday");
    await userEvent.click(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.keepScores) }));
    const weight = canvas.getByRole("group", { name: RATING_WEIGHT });
    await expect(within(weight).getByRole("radio", { name: "Half" })).toBeChecked();
    await expect(weight).toHaveAccessibleDescription(ratingWeightWords.Half.rule);
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.create.save }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.created`, /^All set!/);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/socials", {
      params: { path: { clubId: CREATE.clubId } },
      body: expect.objectContaining({ keepScores: true, ratingWeight: "Half" }),
    });
  },
};

export const SettingsSaved: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.edit.save }));
    await landedOn(
      canvas,
      `${SOCIAL_PAGE}?notice=social.saved`,
      /^Got it! The weeks still to come follow the new settings, except what a week changed for itself\.$/,
    );
  },
};

export const RatingWeightKept: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    const keepScores = canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.keepScores) });
    await userEvent.click(keepScores);
    await expect(canvas.queryByRole("group", { name: RATING_WEIGHT })).toBeNull();
    await userEvent.click(keepScores);
    await expect(within(canvas.getByRole("group", { name: RATING_WEIGHT })).getByRole("radio", { name: "In full" })).toBeChecked();
    await userEvent.click(keepScores);
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.edit.save }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ keepScores: false, ratingWeight: "Full" }),
    });
  },
};

export const DrawnByItsOwnRatings: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    const own = (): HTMLElement | null => canvas.queryByRole("checkbox", { name: new RegExp(socialFormWords.ownRatings) });
    await expect(own()).not.toBeChecked();
    await userEvent.click(own()!);
    const keepScores = canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.keepScores) });
    await userEvent.click(keepScores);
    await expect(own()).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.edit.save }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ keepScores: false, drawsUseSocialRating: true }),
    });
  },
};

export const RatingsShownToMembers: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    const show = (): HTMLElement | null => canvas.queryByRole("checkbox", { name: new RegExp(socialFormWords.showRatings) });
    await expect(show()).not.toBeChecked();
    await userEvent.click(show()!);
    const keepScores = canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.keepScores) });
    await userEvent.click(keepScores);
    await expect(show()).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.edit.save }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ keepScores: false, showRatingsToMembers: true }),
    });
  },
};

export const SinglesOnlyOffersNoRatingsOfItsOwn: Story = {
  args: Settings.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("radio", { name: singlesWords.Only.label }));
    await expect(canvas.queryByRole("checkbox", { name: new RegExp(socialFormWords.ownRatings) })).toBeNull();
    await expect(canvas.queryByRole("checkbox", { name: new RegExp(socialFormWords.showRatings) })).toBeNull();
    await expect(canvas.getByRole("group", { name: RATING_WEIGHT })).toBeVisible();
  },
};

/** It may have some from doubles before. */
export const SinglesOnlyCanTurnItsRatingsOff: Story = {
  args: {
    mode: "edit",
    clubCourts: CLUB_COURTS,
    socialId: SOCIAL_ID,
    social: { ...FRIDAY_MORNINGS, singles: "Only", drawsUseSocialRating: true, showRatingsToMembers: true },
  },
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.ownRatings) }));
    await userEvent.click(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.showRatings) }));
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.edit.save }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ singles: "Only", drawsUseSocialRating: false, showRatingsToMembers: false }),
    });
  },
};

export const InvitationOnlyTurnedOn: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    const invitationOnly = canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.invitationOnly) });
    await expect(invitationOnly).not.toBeChecked();
    await expect(canvas.queryByText(socialFormWords.uninvitedLeave)).toBeNull();
    await userEvent.click(invitationOnly);
    await expect(canvas.getByText(socialFormWords.uninvitedLeave)).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.edit.save }));
    await landedOn(canvas, `${SOCIAL_PAGE}?notice=social.saved`, /^Got it!/);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}", {
      params: { path: { socialId: SOCIAL_ID } },
      body: expect.objectContaining({ invitationOnly: true }),
    });
  },
};

export const InvitationOnlySettings: Story = {
  args: { ...Settings.args, social: { ...FRIDAY_MORNINGS, invitationOnly: true } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("checkbox", { name: new RegExp(socialFormWords.invitationOnly) })).toBeChecked();
    await expect(canvas.queryByText(socialFormWords.uninvitedLeave)).toBeNull();
  },
};

export const WeekSaved: Story = {
  args: Week.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_WEEK]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.week.save }));
    await landedOn(canvas, `${SOCIAL_PAGE}/weeks/2026-11-26?notice=week.saved`, socialWeekNotices.words.done.saved);
  },
};

export const SettingsGone: Story = {
  args: Settings.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE_SETTINGS]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: socialFormModeWords.edit.save }));
    await landedOn(canvas, SOCIAL_PAGE, /^$/);
  },
};

const refusedInTheForm = (
  args: Story["args"],
  [field, typed]: [label: string, typed: string],
  press: string,
  script: ApiScript,
  description: string,
): Story => ({
  args,
  beforeEach: () => scriptApi(script),
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByLabelText(field));
    await userEvent.type(canvas.getByLabelText(field), typed);
    await userEvent.click(canvas.getByRole("button", { name: press }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(refusalText({ title: socialFormModeWords.edit.refused, description }));
    await expect(canvas.getByLabelText(field)).toHaveValue(typed);
    await expect(redirect).not.toHaveBeenCalled();
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const SettingsOfAnEndedSocial = refusedInTheForm(
  Settings.args,
  [socialFormWords.name, "Friday Evenings"],
  socialFormModeWords.edit.save,
  { [SAVE_SETTINGS]: { status: 409, body: { type: "social-ended" } } },
  SOCIAL_ENDED,
);

export const WeekStarted = refusedInTheForm(
  Week.args,
  [socialFormWords.note, "Bring a jumper."],
  socialFormModeWords.week.save,
  { [SAVE_WEEK]: { status: 409, body: { type: "session-started" } } },
  socialFormWords.weekStarted,
);

export const WeekChanged = refusedInTheForm(
  Week.args,
  [socialFormWords.note, "Bring a jumper."],
  socialFormModeWords.week.save,
  { [SAVE_WEEK]: { status: 409, body: { type: "something-new" } } },
  THINGS_MOVED,
);

export const NotOffered = refusedInTheForm(
  Settings.args,
  [socialFormWords.name, "Friday Evenings"],
  socialFormModeWords.edit.save,
  { [SAVE_SETTINGS]: { status: 400, body: { title: "Bad Request", status: 400 } } },
  NOT_OFFERED.choices,
);
