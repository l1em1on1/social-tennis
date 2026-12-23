import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { GameArrangement } from "./game-arrangement";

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

/** Two days suit everyone, each with the time they share; nothing agreed yet: the form starts on the first of them. */
export const SharedDays: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("link", { name: "Add to calendar" })).toBeNull();
    await expect(
      within(canvas.getByRole("list", { name: "Days that suit everyone" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Tue 24 Nov, 18:30–22:00", "Fri 27 Nov, any time"]);
    await expect(canvas.getByLabelText("Agreed date")).toHaveValue("2026-11-24");
    await expect(canvas.getByLabelText("Start time")).toHaveValue("18:30");
    await expect(canvas.getByRole("button", { name: "Save" })).toBeVisible();
  },
};

/** Tapping a day fills in its date and when it starts. One that suits any time leaves the time as it was. */
export const PickADay: Story = {
  play: async ({ canvas, userEvent }) => {
    const [tuesday, friday] = within(canvas.getByRole("list", { name: "Days that suit everyone" })).getAllByRole("button");
    await expect(tuesday).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(friday);
    await expect(friday).toHaveAttribute("aria-pressed", "true");
    await expect(tuesday).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByLabelText("Agreed date")).toHaveValue("2026-11-27");
    await expect(canvas.getByLabelText("Start time")).toHaveValue("18:30");
    await userEvent.clear(canvas.getByLabelText("Start time"));
    await userEvent.click(tuesday);
    await expect(canvas.getByLabelText("Agreed date")).toHaveValue("2026-11-24");
    await expect(canvas.getByLabelText("Start time")).toHaveValue("18:30");
  },
};

/** Agreed, with who set it; any of them can change it. */
export const Agreed: Story = {
  args: { date: "2026-11-27", startTime: "19:00:00", court: "6 - astro", dateSetBy: "Chris Lee" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("note")).toHaveTextContent("Agreed for Fri 27 Nov, 19:00 · 6 - astro, set by Chris Lee");
    await expect(canvas.getByLabelText("Start time")).toHaveValue("19:00");
    await expect(canvas.getByRole("link", { name: "Add to calendar" })).toHaveAttribute(
      "href",
      "/games/00000000-0000-4000-8000-000000000001/calendar",
    );
    await expect(canvas.getByRole("button", { name: "Change" })).toBeVisible();
  },
};

/** No day suits everyone yet, because someone hasn't said: it names them. */
export const Waiting: Story = {
  args: { availability: { shared: [], notGiven: ["Ella Grant"] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/^None yet: waiting for Ella Grant to say when they're free\./)).toBeVisible();
  },
};
