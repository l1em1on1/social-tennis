import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState, type ComponentProps, type ReactNode } from "react";
import { expect, within } from "storybook/test";
import { GameArrangement } from "./game-arrangement";
import { arrangeWords } from "@/words/game";

const meta = {
  title: "Games/GameArrangement",
  component: GameArrangement,
  args: {
    gameId: "00000000-0000-4000-8000-000000000001",
    leagueId: "00000000-0000-4000-8000-000000000002",
    playerId: "00000000-0000-4000-8000-000000000003",
    availability: {
      shared: [
        { date: "2026-11-24", from: "18:30:00", to: "22:00:00" },
        { date: "2026-11-27", from: null, to: null },
      ],
      notGiven: [],
    },
    stageStart: "2026-11-01",
  },
} satisfies Meta<typeof GameArrangement>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SharedDays: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("link", { name: arrangeWords.addToCalendar })).toBeNull();
    await expect(
      within(canvas.getByRole("list", { name: arrangeWords.shared.title }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Tue 24 Nov, 18:30–22:00", "Fri 27 Nov, any time"]);
    await expect(canvas.getByLabelText(arrangeWords.date.label)).toHaveValue("2026-11-24");
    await expect(canvas.getByLabelText(arrangeWords.start.label)).toHaveValue("18:30");
    await expect(canvas.getByRole("button", { name: arrangeWords.save })).toBeVisible();
  },
};

export const PickADay: Story = {
  play: async ({ canvas, userEvent }) => {
    const [tuesday, friday] = within(canvas.getByRole("list", { name: arrangeWords.shared.title })).getAllByRole("button");
    await expect(tuesday).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(friday);
    await expect(friday).toHaveAttribute("aria-pressed", "true");
    await expect(tuesday).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByLabelText(arrangeWords.date.label)).toHaveValue("2026-11-27");
    await expect(canvas.getByLabelText(arrangeWords.start.label)).toHaveValue("18:30");
    await userEvent.clear(canvas.getByLabelText(arrangeWords.start.label));
    await userEvent.click(tuesday);
    await expect(canvas.getByLabelText(arrangeWords.date.label)).toHaveValue("2026-11-24");
    await expect(canvas.getByLabelText(arrangeWords.start.label)).toHaveValue("18:30");
  },
};

export const DaysChange: Story = {
  render: (args) => <WithASub {...args} />,
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByLabelText(arrangeWords.date.label)).toHaveValue("2026-11-24");
    await userEvent.click(canvas.getByRole("button", { name: "Name a sub" }));
    await expect(canvas.getByLabelText(arrangeWords.date.label)).toHaveValue("2026-11-28");
    await expect(canvas.getByLabelText(arrangeWords.start.label)).toHaveValue("10:00");
    await expect(canvas.getByRole("button", { name: "Sat 28 Nov, 10:00–12:00" })).toHaveAttribute("aria-pressed", "true");
  },
};

function WithASub(args: ComponentProps<typeof GameArrangement>): ReactNode {
  const [named, setNamed] = useState(false);
  const shared = [{ date: "2026-11-28", from: "10:00:00", to: "12:00:00" }];
  return (
    <>
      <button type="button" onClick={() => setNamed(true)}>
        Name a sub
      </button>
      <GameArrangement {...args} availability={named ? { shared, notGiven: [] } : args.availability} />
    </>
  );
}

export const Agreed: Story = {
  args: { date: "2026-11-27", startTime: "19:00:00", court: "6 - astro", dateSetBy: "Chris Lee" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("note")).toHaveTextContent(
      `${arrangeWords.agreedFor("Fri 27 Nov, 19:00 · 6 - astro")}, ${arrangeWords.setBy("Chris Lee")}`,
    );
    await expect(canvas.getByLabelText(arrangeWords.start.label)).toHaveValue("19:00");
    await expect(canvas.getByRole("link", { name: arrangeWords.addToCalendar })).toHaveAttribute(
      "href",
      "/games/00000000-0000-4000-8000-000000000001/calendar",
    );
    await expect(canvas.getByRole("button", { name: arrangeWords.change })).toBeVisible();
  },
};

export const Waiting: Story = {
  args: { availability: { shared: [], notGiven: ["Ella Grant"] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(arrangeWords.shared.waitingFor("Ella Grant"))).toBeVisible();
  },
};
