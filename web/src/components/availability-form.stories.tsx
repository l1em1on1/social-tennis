import { availabilityWords } from "@/words/availability";
import { usualWeekWords } from "@/words/profiles";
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

export const PickedDays: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("checkbox", { name: "Tuesday 24 November" })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: "Wednesday 25 November" })).not.toBeChecked();
    // The calendar starts today, under its weekday: the days before it, which can't be picked, aren't shown.
    await expect(canvas.getAllByRole("checkbox")[0]).toHaveAccessibleName("Friday 20 November");
    await expect(canvas.queryByRole("checkbox", { name: "Thursday 19 November" })).toBeNull();
    const list = canvas.getByRole("list", { name: availabilityWords.days });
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

export const TickingAndChanging: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: "Wednesday 25 November" }));
    const list = canvas.getByRole("list", { name: availabilityWords.days });
    await expect(within(list).getByText("Wed 25 Nov")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.editDay("Wednesday 25 November") }));
    await userEvent.click(
      within(canvas.getByRole("group", { name: "Wednesday 25 November" })).getByRole("radio", { name: usualWeekWords.window }),
    );
    await expect(canvas.getByLabelText(availabilityWords.fromFor("Wednesday 25 November"))).toBeVisible();
    // Its times not given yet: the summary asks for them, in the app's words.
    await expect(within(list).getByText("Wed 25 Nov").closest("p")).toHaveTextContent("Wed 25 Nov · pick your times changed");
    // A row folded away keeps its fields in the form, so its own time is still sent.
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.doneDay("Wednesday 25 November") }));
    await expect(canvas.getByLabelText(availabilityWords.fromFor("Wednesday 25 November"))).not.toBeVisible();
    await expect(canvas.getByLabelText(availabilityWords.fromFor("Thursday 26 November"))).toHaveValue("10:00");
    await userEvent.click(canvas.getByRole("checkbox", { name: "Wednesday 25 November" }));
    await expect(within(list).queryByText("Wed 25 Nov")).toBeNull();
  },
};

export const TwoMonths: Story = {
  args: { lastDay: "2026-12-10", days: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("group", { name: "November 2026" })).toBeVisible();
    await expect(canvas.getByRole("group", { name: "December 2026" })).toBeVisible();
    await expect(canvas.getByText(availabilityWords.empty)).toBeVisible();
  },
};

export const SummaryMatchesTheChoice: Story = {
  play: async ({ canvas, userEvent }) => {
    const list = canvas.getByRole("list", { name: availabilityWords.days });
    const tuesday = (): HTMLParagraphElement => within(list).getByText("Tue 24 Nov").closest("p")!;
    // Times typed for Thursday's own window show once its row is folded away.
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.editDay("Thursday 26 November") }));
    await userEvent.clear(canvas.getByLabelText(availabilityWords.toFor("Thursday 26 November")));
    await userEvent.type(canvas.getByLabelText(availabilityWords.toFor("Thursday 26 November")), "13:00");
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.doneDay("Thursday 26 November") }));
    await expect(within(list).getByText("Thu 26 Nov").closest("p")).toHaveTextContent("Thu 26 Nov · 10:00–13:00 changed");
    // Tuesday set to any time, then unticked and ticked again: back to its default, in the summary and the choice.
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.editDay("Tuesday 24 November") }));
    await userEvent.click(
      within(canvas.getByRole("group", { name: "Tuesday 24 November" })).getByRole("radio", { name: usualWeekWords.anyTime }),
    );
    await expect(tuesday()).toHaveTextContent("Tue 24 Nov · any time changed");
    await userEvent.click(canvas.getByRole("checkbox", { name: "Tuesday 24 November" }));
    await userEvent.click(canvas.getByRole("checkbox", { name: "Tuesday 24 November" }));
    await expect(tuesday()).toHaveTextContent("Tue 24 Nov · 18:00–22:00 usual");
    await expect(
      within(canvas.getByRole("group", { name: "Tuesday 24 November" })).getByRole("radio", { name: availabilityWords.defaultTime }),
    ).toBeChecked();
  },
};

/** The day is folded away when it's saved: it opens at the box to fix. */
export const EndsBeforeItStarts: Story = {
  play: async ({ canvas, userEvent }) => {
    const day = "Thursday 26 November";
    const from = canvas.getByLabelText<HTMLInputElement>(availabilityWords.fromFor(day));
    const to = canvas.getByLabelText<HTMLInputElement>(availabilityWords.toFor(day));
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.editDay(day) }));
    await userEvent.clear(from);
    await userEvent.type(from, "14:00");
    // Still on its way to the other box, which may be about to change too.
    await userEvent.click(to);
    await expect(canvas.queryByText(availabilityWords.problem.order)).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.doneDay(day) }));
    await expect(canvas.getByText("Thu 26 Nov").closest("p")).toHaveTextContent(`Thu 26 Nov · ${availabilityWords.backwards} changed`);
    await userEvent.click(canvas.getByRole("button", { name: availabilityWords.save }));
    await expect(to).toBeVisible();
    await expect(to).toHaveFocus();
    await expect(to).toHaveAccessibleDescription(availabilityWords.problem.order);
    await expect(from).toHaveValue("14:00");
    await userEvent.clear(to);
    await userEvent.type(to, "16:00");
    await expect(to).toBeValid();
    await expect(canvas.queryByText(availabilityWords.problem.order)).toBeNull();
  },
};

export const NoDaysLeft: Story = {
  args: { today: "2026-12-02", lastDay: "2026-11-30", days: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(availabilityWords.none)).toBeVisible();
    await expect(canvas.queryByRole("checkbox")).toBeNull();
    await expect(canvas.queryByRole("button", { name: availabilityWords.save })).toBeNull();
  },
};
