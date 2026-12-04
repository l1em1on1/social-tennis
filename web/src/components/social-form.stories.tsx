import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { SocialForm, type SocialSettings } from "./social-form";

const SOCIAL_ID = "00000000-0000-4000-8000-000000000051";
/** A new Social's: each story names its own, since the form's props differ by mode. */
const CREATE = { mode: "create", clubId: "00000000-0000-4000-8000-000000000001" } as const;

const meta = {
  title: "Forms/SocialForm",
  component: SocialForm,
  args: CREATE,
} satisfies Meta<typeof SocialForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A new social (#15): every setting #15 lists, with what a week makes. */
export const New: Story = {
  args: CREATE,
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Day")).toHaveValue("");
    await expect(canvas.getByRole("radio", { name: "No singles" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Anyone" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: /Keep scores/ })).not.toBeChecked();
    // Round 1's start is only for the river.
    await expect(canvas.queryByRole("group", { name: "Round 1" })).toBeNull();
    await expect(canvas.getByText(/4 rounds of 30 minutes, on 2 courts, for up to 8 players/)).toBeVisible();
  },
};

/** Up and down the river asks how round 1 is drawn; singles only halves the places. */
export const River: Story = {
  args: CREATE,
  play: async ({ canvas, userEvent }) => {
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
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Thursday Club Night");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Thursday");
    await userEvent.click(canvas.getByRole("button", { name: "Create social" }));
    await canvas.findByText("That social wasn't created");
    await expect(canvas.getByLabelText("Round (minutes)")).toHaveAccessibleDescription(/A round can't be longer than the social./);
    // Nothing typed is lost.
    await expect(canvas.getByLabelText("Name")).toHaveValue("Thursday Club Night");
  },
};

/** Friday Mornings' settings, as its manager changes them. */
const FRIDAY_MORNINGS: SocialSettings = {
  name: "Friday Mornings",
  weekday: "Friday",
  startTime: "10:00:00",
  endTime: "12:00:00",
  roundMinutes: 20,
  courts: 2,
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
  args: { mode: "edit", socialId: SOCIAL_ID, social: FRIDAY_MORNINGS },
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
 * Court names (#120): a box for each court, as many as the Courts field says, court 1 the top court. Fewer courts and
 * then more again gives a name back.
 */
export const CourtNames: Story = {
  args: { mode: "edit", socialId: SOCIAL_ID, social: { ...FRIDAY_MORNINGS, courtNames: ["Astro 3", "Astro 4"] } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("group", { name: "Court names (optional)" })).toHaveAccessibleDescription(
      "Members see them in the draw. Court 1 is the top court, and a singles court comes after the doubles. You can change any week's.",
    );
    await expect(canvas.getByLabelText("Court 1")).toHaveValue("Astro 3");
    await expect(canvas.getByLabelText("Court 2")).toHaveValue("Astro 4");
    await userEvent.clear(canvas.getByLabelText("Courts"));
    await userEvent.type(canvas.getByLabelText("Courts"), "3");
    await expect(canvas.getByLabelText("Court 3")).toHaveValue("");
    await userEvent.clear(canvas.getByLabelText("Courts"));
    await userEvent.type(canvas.getByLabelText("Courts"), "1");
    await expect(canvas.queryByLabelText("Court 2")).toBeNull();
    await userEvent.clear(canvas.getByLabelText("Courts"));
    await userEvent.type(canvas.getByLabelText("Courts"), "2");
    await expect(canvas.getByLabelText("Court 2")).toHaveValue("Astro 4");
  },
};

/** One week: its times, courts, draw and singles, and a note, for that week alone; a start gone already is refused. */
export const Week: Story = {
  args: {
    mode: "week",
    socialId: SOCIAL_ID,
    date: "2026-11-26",
    week: {
      startTime: "19:00:00",
      endTime: "21:00:00",
      courts: 1,
      format: "FullRedraw",
      riverStart: null,
      singles: "Allowed",
      note: "Just court 3 this week: the juniors have the rest.",
    },
    roundMinutes: 30,
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByLabelText("Name")).toBeNull();
    await expect(canvas.getByLabelText("Note for this week (optional)")).toHaveValue("Just court 3 this week: the juniors have the rest.");
    await expect(canvas.getByText(/4 rounds of 30 minutes, on 1 court, for up to 4 players/)).toHaveTextContent(/^This week:/);
    await userEvent.click(canvas.getByRole("button", { name: "Save this week" }));
    await canvas.findByText("That didn't save");
    await expect(canvas.getByLabelText("Starts")).toHaveAccessibleDescription("That time has gone already. Pick one still to come.");
  },
};
