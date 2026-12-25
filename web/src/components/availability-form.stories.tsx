import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { AvailabilityForm } from "./availability-form";

const meta = {
  title: "Forms/AvailabilityForm",
  component: AvailabilityForm,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    playerId: "00000000-0000-4000-8000-000000000002",
    firstDay: "2026-11-01",
    lastDay: "2026-11-30",
    today: "2026-11-20",
    defaults: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((weekday) => ({
      weekday: weekday as "Monday",
      from: "18:00:00",
      to: "22:00:00",
    })),
    // Tuesday at its default, Thursday a morning of its own, Friday any time, Saturday at the weekend default.
    days: [
      { date: "2026-11-24", times: "Default", from: "18:00:00", to: "22:00:00" },
      { date: "2026-11-26", times: "Window", from: "10:00:00", to: "12:00:00" },
      { date: "2026-11-27", times: "AnyTime", from: null, to: null },
      { date: "2026-11-28", times: "Default", from: null, to: null },
    ],
  },
} satisfies Meta<typeof AvailabilityForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The calendar ticks the days picked; the list below gives each its time, a day's own marked as such. */
export const PickedDays: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("checkbox", { name: "Tuesday 24 November" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: "Wednesday 25 November" })).not.toBeChecked();
    // The calendar starts today, under its weekday: the days before it, which can't be picked, aren't shown.
    await expect(canvas.getAllByRole("checkbox")[0]).toHaveAccessibleName("Friday 20 November");
    await expect(canvas.queryByRole("checkbox", { name: "Thursday 19 November" })).toBeNull();
    const list = canvas.getByRole("list", { name: "Your days" });
    await expect(
      within(list)
        .getAllByRole("listitem")
        .map((item) => item.querySelector("p")?.textContent),
    ).toEqual([
      "Tue 24 Nov · 18:00–22:00 usual",
      "Thu 26 Nov · 10:00–12:00 changed",
      "Fri 27 Nov · any time changed",
      "Sat 28 Nov · any time usual",
    ]);
  },
};

/** Ticking a day adds it to the list at its default; "Change" opens its times, and its own window shows. */
export const TickingAndChanging: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Wednesday 25 November" }));
    const list = canvas.getByRole("list", { name: "Your days" });
    await expect(within(list).getByText("Wed 25 Nov")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Change Wednesday 25 November" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Wednesday 25 November" })).getByRole("radio", { name: "From – to" }));
    await expect(canvas.getByLabelText("Wednesday 25 November, from")).toBeVisible();
    // Its times not given yet: the summary asks for them, in the app's words.
    await expect(within(list).getByText("Wed 25 Nov").closest("p")).toHaveTextContent("Wed 25 Nov · pick your times changed");
    // A row folded away keeps its fields in the form, so its own time is still sent.
    await userEvent.click(canvas.getByRole("button", { name: "Done with Wednesday 25 November" }));
    await expect(canvas.getByLabelText("Wednesday 25 November, from")).not.toBeVisible();
    await expect(canvas.getByLabelText("Thursday 26 November, from")).toHaveValue("10:00");
    // Unticked, it leaves the list.
    await userEvent.click(canvas.getByRole("checkbox", { name: "Wednesday 25 November" }));
    await expect(within(list).queryByText("Wed 25 Nov")).toBeNull();
  },
};

/** A Stage held past its deadline takes days into the next month: each month is its own group. */
export const TwoMonths: Story = {
  args: { lastDay: "2026-12-10", days: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("group", { name: "November 2026" })).toBeVisible();
    await expect(canvas.getByRole("group", { name: "December 2026" })).toBeVisible();
    await expect(canvas.getByText("None picked yet: tick the days you could play.")).toBeVisible();
  },
};

/** A day's summary says what Save sends: the times being typed show, and a day unticked then ticked again starts afresh. */
export const SummaryMatchesTheChoice: Story = {
  play: async ({ canvas, userEvent }) => {
    const list = canvas.getByRole("list", { name: "Your days" });
    /** The list's line for Tuesday 24 November, with its times. */
    const tuesday = (): HTMLParagraphElement => within(list).getByText("Tue 24 Nov").closest("p")!;
    // Times typed for Thursday's own window show once its row is folded away.
    await userEvent.click(canvas.getByRole("button", { name: "Change Thursday 26 November" }));
    await userEvent.clear(canvas.getByLabelText("Thursday 26 November, to"));
    await userEvent.type(canvas.getByLabelText("Thursday 26 November, to"), "13:00");
    await userEvent.click(canvas.getByRole("button", { name: "Done with Thursday 26 November" }));
    await expect(within(list).getByText("Thu 26 Nov").closest("p")).toHaveTextContent("Thu 26 Nov · 10:00–13:00 changed");
    // Tuesday set to any time, then unticked and ticked again: back to its default, in the summary and the choice.
    await userEvent.click(canvas.getByRole("button", { name: "Change Tuesday 24 November" }));
    await userEvent.click(within(canvas.getByRole("group", { name: "Tuesday 24 November" })).getByRole("radio", { name: "Any time" }));
    await expect(tuesday()).toHaveTextContent("Tue 24 Nov · any time changed");
    await userEvent.click(canvas.getByRole("checkbox", { name: "Tuesday 24 November" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Tuesday 24 November" }));
    await expect(tuesday()).toHaveTextContent("Tue 24 Nov · 18:00–22:00 usual");
    await expect(within(canvas.getByRole("group", { name: "Tuesday 24 November" })).getByRole("radio", { name: "Usual" })).toBeChecked();
  },
};

/** A last Stage held up past the League's end: no day is left to pick, so there's no calendar and nothing to save. */
export const NoDaysLeft: Story = {
  args: { today: "2026-12-02", lastDay: "2026-11-30", days: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No days left to pick in this Stage.")).toBeVisible();
    await expect(canvas.queryByRole("checkbox")).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Save my days" })).toBeNull();
  },
};
