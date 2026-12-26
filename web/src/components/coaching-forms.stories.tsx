import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { CoachForm } from "./coach-form";
import { CoachingSessionForm } from "./coaching-session-form";
import { COACH, MANAGED_IMPROVERS, RIVERSIDE_ID } from "./coaching-story-data";

const SESSIONS = "/clubs/{clubId}/coaching/sessions";
const SESSION = "/clubs/{clubId}/coaching/sessions/{sessionId}";
const COACHES = "/clubs/{clubId}/coaching/coaches";
const SAVED = `/manage/clubs/${RIVERSIDE_ID}/coaching?notice=coaching.saved`;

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
    await userEvent.type(canvas.getByLabelText("Name"), "Mini Tennis");
    await userEvent.selectOptions(canvas.getByLabelText("For"), "Juniors");
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Saturday");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(SAVED));
    await expect(apiCall).toHaveBeenCalledWith("POST", SESSIONS, {
      params: { path: { clubId: RIVERSIDE_ID } },
      body: { name: "Mini Tennis", audience: "Juniors", weekday: "Saturday", startTime: "18:00", endTime: "19:00", places: null, note: "" },
    });
  },
};

export const EndsBeforeItStarts: Story = {
  args: { session: MANAGED_IMPROVERS },
  parameters: { chromatic: { disableSnapshot: false } },
  beforeEach: () => scriptApi({ [`PUT ${SESSION}`]: { status: 400, body: { errors: { endTime: ["The API's own words."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByLabelText("Name"));
    await userEvent.type(canvas.getByLabelText("Name"), "Better players");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Fix the fields marked below and try again.");
    await expect(canvas.getByLabelText("Ends")).toHaveAccessibleDescription("It has to end after it starts, on the same day.");
    await expect(canvas.getByLabelText("Name")).toHaveValue("Better players");
    await expect(redirect).not.toHaveBeenCalled();
  },
};

export const PlayersInOnTheOldDay: Story = {
  args: { session: MANAGED_IMPROVERS },
  beforeEach: () => scriptApi({ [`PUT ${SESSION}`]: { status: 409, body: { type: "coaching-players-in" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("Day"), "Wednesday");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(canvas.getByLabelText("Day")).toHaveAccessibleDescription(/^People are in for a week still to come/));
    await expect(canvas.getByLabelText("Day")).toHaveValue("Wednesday");
  },
};

export const CoachEmailRefused: Story = {
  render: () => <CoachForm clubId={RIVERSIDE_ID} />,
  beforeEach: () => scriptApi({ [`POST ${COACHES}`]: { status: 400, body: { errors: { email: ["The API's own words."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), COACH.name);
    await userEvent.type(canvas.getByLabelText("Contact email"), "casey@lane");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(canvas.getByLabelText("Contact email")).toHaveAccessibleDescription(/That email address didn't work\. Check it for typos\.$/),
    );
    await expect(canvas.getByLabelText("Name")).toHaveValue(COACH.name);
  },
};
