import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { usualWeekWords } from "@/words/profiles";
import { DefaultTimesForm } from "./default-times-form";
import { availabilityWords } from "@/words/availability";

const meta = {
  title: "Forms/DefaultTimesForm",
  component: DefaultTimesForm,
  args: {
    playerId: "00000000-0000-4000-8000-000000000002",
    defaults: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((weekday) => ({
      weekday: weekday as "Monday",
      from: "18:00:00",
      to: "22:00:00",
    })),
  },
} satisfies Meta<typeof DefaultTimesForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WeekdayEvenings: Story = {
  play: async ({ canvas, userEvent }) => {
    const monday = canvas.getByRole("group", { name: "Monday" });
    await expect(canvas.getAllByRole("radio", { name: usualWeekWords.window, checked: true })).toHaveLength(5);
    await expect(canvas.getAllByRole("radio", { name: usualWeekWords.anyTime, checked: true })).toHaveLength(2);
    await expect(canvas.getByLabelText(availabilityWords.fromFor("Monday"))).toHaveValue("18:00");
    await expect(canvas.getByLabelText(availabilityWords.fromFor("Saturday"))).not.toBeVisible();
    await userEvent.click(canvas.getAllByRole("radio", { name: usualWeekWords.anyTime })[0]);
    await expect(canvas.getByLabelText(availabilityWords.fromFor("Monday"))).not.toBeVisible();
    await expect(monday).toBeVisible();
  },
};

export const TimesMissing: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getAllByRole("radio", { name: usualWeekWords.window })[5]);
    const from = canvas.getByLabelText<HTMLInputElement>(availabilityWords.fromFor("Saturday"));
    const to = canvas.getByLabelText<HTMLInputElement>(availabilityWords.toFor("Saturday"));
    await userEvent.click(canvas.getByRole("button", { name: usualWeekWords.submit }));
    await expect(from).toHaveFocus();
    await expect(from).toHaveAccessibleDescription(availabilityWords.problem["no-start"]);
    await userEvent.type(from, "10:00");
    await expect(from).toBeValid();
    await expect(to).toHaveAccessibleDescription(availabilityWords.problem["no-end"]);
    await userEvent.type(to, "09:00");
    await expect(to).toHaveAccessibleDescription(availabilityWords.problem.order);
  },
};

/** React resets a form once its action finishes, a refused save's too. */
export const KeepsWhatWasTyped: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const to = canvas.getByLabelText(availabilityWords.toFor("Monday"));
    await userEvent.clear(to);
    await userEvent.type(to, "20:30");
    await userEvent.click(canvas.getAllByRole("radio", { name: usualWeekWords.anyTime })[1]);
    canvasElement.querySelector("form")?.reset();
    await expect(to).toHaveValue("20:30");
    await expect(canvas.getAllByRole("radio", { name: usualWeekWords.anyTime })[1]).toBeChecked();
  },
};

export const ToldBeforeTheSave: Story = {
  play: async ({ canvas, userEvent }) => {
    const to = canvas.getByLabelText(availabilityWords.toFor("Monday"));
    await userEvent.clear(to);
    await userEvent.type(to, "17:00");
    await expect(canvas.queryByText(availabilityWords.problem.order)).toBeNull();
    await userEvent.click(canvas.getByRole("group", { name: "Tuesday" }));
    await expect(to).toHaveAccessibleDescription(availabilityWords.problem.order);
  },
};
