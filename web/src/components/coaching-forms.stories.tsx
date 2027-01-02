import { levelRangeWords } from "@/words/levels";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { manageCoachingWords } from "@/words/coaching";
import { CoachForm } from "./coach-form";
import { CoachingSessionForm } from "./coaching-session-form";
import { COACH, MANAGED_IMPROVERS, RIVERSIDE_ID } from "./coaching-story-data";

const SESSIONS = "/clubs/{clubId}/coaching/sessions";
const SESSION = "/clubs/{clubId}/coaching/sessions/{sessionId}";
const COACHES = "/clubs/{clubId}/coaching/coaches";
const SAVED = `/manage/clubs/${RIVERSIDE_ID}/coaching?notice=coaching.saved`;

const { form: words } = manageCoachingWords;
const { session, coach } = words;

const meta = {
  title: "Forms/Coaching",
  component: CoachingSessionForm,
  args: { clubId: RIVERSIDE_ID },
} satisfies Meta<typeof CoachingSessionForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SessionAdded: Story = {
  beforeEach: () => scriptApi({ [`POST ${SESSIONS}`]: { status: 201, body: { id: MANAGED_IMPROVERS.id } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(session.name.label), "Mini Tennis");
    await userEvent.selectOptions(canvas.getByLabelText(session.audience.label), "Juniors");
    await userEvent.selectOptions(canvas.getByLabelText(session.weekday.label), "Saturday");
    await userEvent.selectOptions(canvas.getByLabelText(levelRangeWords.ends.minLevel), "1");
    await userEvent.selectOptions(canvas.getByLabelText(levelRangeWords.ends.maxLevel), "2");
    await userEvent.click(canvas.getByRole("button", { name: words.save }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(SAVED));
    await expect(apiCall).toHaveBeenCalledWith("POST", SESSIONS, {
      params: { path: { clubId: RIVERSIDE_ID } },
      body: {
        name: "Mini Tennis",
        audience: "Juniors",
        weekday: "Saturday",
        startTime: "18:00",
        endTime: "19:00",
        places: null,
        note: "",
        minLevel: 1,
        maxLevel: 2,
        takesReplies: true,
      },
    });
  },
};

export const JustToRead: Story = {
  args: { session: MANAGED_IMPROVERS },
  beforeEach: () => scriptApi({ [`PUT ${SESSION}`]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: new RegExp(`^${session.takesReplies.label}`) }));
    await expect(canvas.queryByLabelText(session.places.label)).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: words.save }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(SAVED));
    await expect(apiCall).toHaveBeenCalledWith(
      "PUT",
      SESSION,
      expect.objectContaining({ body: expect.objectContaining({ takesReplies: false, places: MANAGED_IMPROVERS.places }) }),
    );
  },
};

/** The browser would refuse the number, but it can't point at a field that isn't there: the API's refusal brings it back. */
export const WrongPlacesWithRepliesOff: Story = {
  args: { session: MANAGED_IMPROVERS },
  beforeEach: () =>
    scriptApi({
      [`PUT ${SESSION}`]: { status: 400, body: { errors: { places: ["The API's own words."] }, codes: { places: [{ code: "invalid" }] } } },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByLabelText(session.places.label));
    await userEvent.type(canvas.getByLabelText(session.places.label), "150");
    await userEvent.click(canvas.getByRole("checkbox", { name: new RegExp(`^${session.takesReplies.label}`) }));
    await userEvent.click(canvas.getByRole("button", { name: words.save }));
    const places = await canvas.findByLabelText(session.places.label);
    await expect(places).toHaveValue(150);
    await expect(places).toHaveAccessibleDescription(expect.stringContaining(session.errors.places));
    await expect(canvas.getByRole("checkbox", { name: new RegExp(`^${session.takesReplies.label}`) })).not.toBeChecked();
  },
};

export const OneEndOfTheLevels: Story = {
  beforeEach: () =>
    scriptApi({
      [`POST ${SESSIONS}`]: {
        status: 400,
        body: { errors: { minLevel: ["The API's own words."] }, codes: { minLevel: [{ code: "invalid" }] } },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(session.name.label), "Improvers");
    await userEvent.selectOptions(canvas.getByLabelText(levelRangeWords.ends.maxLevel), "3");
    await userEvent.click(canvas.getByRole("button", { name: words.save }));
    await waitFor(() => expect(canvas.getByLabelText(levelRangeWords.ends.minLevel)).toHaveAccessibleDescription(session.errors.minLevel));
    await expect(canvas.getByLabelText(levelRangeWords.ends.maxLevel)).toHaveValue("3");
  },
};

export const EndsBeforeItStarts: Story = {
  args: { session: MANAGED_IMPROVERS },
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () =>
    scriptApi({
      [`PUT ${SESSION}`]: {
        status: 400,
        body: { errors: { endTime: ["The API's own words."] }, codes: { endTime: [{ code: "invalid" }] } },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByLabelText(session.name.label));
    await userEvent.type(canvas.getByLabelText(session.name.label), "Better players");
    await userEvent.click(canvas.getByRole("button", { name: words.save }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(words.refused);
    await expect(canvas.getByLabelText(session.endTime.label)).toHaveAccessibleDescription(session.errors.endTime);
    await expect(canvas.getByLabelText(session.name.label)).toHaveValue("Better players");
    await expect(redirect).not.toHaveBeenCalled();
  },
};

export const PlayersInOnTheOldDay: Story = {
  args: { session: MANAGED_IMPROVERS },
  beforeEach: () => scriptApi({ [`PUT ${SESSION}`]: { status: 409, body: { type: "coaching-players-in" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText(session.weekday.label), "Wednesday");
    await userEvent.click(canvas.getByRole("button", { name: words.save }));
    await waitFor(() => expect(canvas.getByLabelText(session.weekday.label)).toHaveAccessibleDescription(words.playersIn));
    await expect(canvas.getByLabelText(session.weekday.label)).toHaveValue("Wednesday");
  },
};

export const CoachEmailRefused: Story = {
  render: () => <CoachForm clubId={RIVERSIDE_ID} />,
  beforeEach: () =>
    scriptApi({
      [`POST ${COACHES}`]: { status: 400, body: { errors: { email: ["The API's own words."] }, codes: { email: [{ code: "invalid" }] } } },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(coach.name.label), COACH.name);
    await userEvent.type(canvas.getByLabelText(coach.email.label), "casey@lane");
    await userEvent.click(canvas.getByRole("button", { name: words.save }));
    await waitFor(() =>
      expect(canvas.getByLabelText(coach.email.label)).toHaveAccessibleDescription(expect.stringContaining(coach.errors.email)),
    );
    await expect(canvas.getByLabelText(coach.name.label)).toHaveValue(COACH.name);
  },
};
