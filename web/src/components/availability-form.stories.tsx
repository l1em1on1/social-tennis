import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { AvailabilityForm } from "./availability-form";

/** One day as the API gives it. */
const day = (date: string, own: boolean, free: boolean, from: string | null = null, to: string | null = null) => ({ date, own, free, from, to });

const meta = {
  title: "Forms/AvailabilityForm",
  component: AvailabilityForm,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    playerId: "00000000-0000-4000-8000-000000000002",
    usualWeek: [
      { weekday: "Tuesday", from: "18:00:00", to: "22:00:00" },
      { weekday: "Saturday", from: null, to: null },
    ],
    // From Monday 23 November: Tuesday from the usual week, Thursday a morning, Friday any time, Saturday not free.
    days: [
      day("2026-11-23", false, false),
      day("2026-11-24", false, true, "18:00:00", "22:00:00"),
      day("2026-11-25", false, false),
      day("2026-11-26", true, true, "10:00:00", "12:00:00"),
      day("2026-11-27", true, true),
      day("2026-11-28", true, false),
      day("2026-11-29", false, false),
      day("2026-11-30", false, false),
    ],
  },
} satisfies Meta<typeof AvailabilityForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The usual week first, then each day: one following the week says what it gives, one set differently shows
 * its own setting, and a window shows its times.
 */
export const UsualWeekAndDays: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("group", { name: "Your usual week" })).toBeVisible();
    await expect(canvas.getByRole("combobox", { name: "Usually on Tuesday" })).toHaveValue("window");
    await expect(canvas.getByLabelText("Usually on Tuesday, from")).toBeVisible();
    await expect(canvas.getByLabelText("Usually on Tuesday, from")).toHaveValue("18:00");
    await expect(canvas.getByRole("combobox", { name: "Usually on Saturday" })).toHaveValue("any");
    await expect(canvas.getByRole("combobox", { name: "Usually on Monday" })).toHaveValue("no");

    const tuesday = canvas.getByRole("combobox", { name: "Tuesday 24 November" });
    await expect(tuesday).toHaveValue("usual");
    await expect(tuesday).toHaveDisplayValue("As usual: 18:00–22:00");
    await expect(canvas.getByRole("combobox", { name: "Thursday 26 November" })).toHaveValue("window");
    await expect(canvas.getByLabelText("Thursday 26 November, to")).toHaveValue("12:00");
    await expect(canvas.getByRole("combobox", { name: "Friday 27 November" })).toHaveValue("any");
    await expect(canvas.getByRole("combobox", { name: "Saturday 28 November" })).toHaveValue("no");
    await expect(canvas.getByRole("combobox", { name: "Sunday 29 November" })).toHaveDisplayValue("As usual: not free");
  },
};

/** A day's times show only for "From … to …", and are then required. */
export const PickingAWindow: Story = {
  play: async ({ canvas, userEvent }) => {
    const sunday = canvas.getByRole("combobox", { name: "Sunday 29 November" });
    const from = canvas.getByLabelText("Sunday 29 November, from");
    await expect(from).not.toBeVisible();
    await userEvent.selectOptions(sunday, "window");
    await expect(from).toBeVisible();
    await expect(from).toBeRequired();
    await userEvent.selectOptions(sunday, "any");
    await expect(from).not.toBeVisible();
  },
};

/** A Stage held past its deadline takes days into the next month (#9): each month is its own group. */
export const TwoMonths: Story = {
  args: { days: [day("2026-11-30", false, false), day("2026-12-01", false, true, "18:00:00", "22:00:00")] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("group", { name: "November 2026" })).toBeVisible();
    await expect(canvas.getByRole("group", { name: "December 2026" })).toBeVisible();
  },
};
