import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { SubstitutesCard } from "./substitutes-card";

const YOU = "00000000-0000-4000-8000-0000000000a1";
const PARTNER = "00000000-0000-4000-8000-0000000000a2";
const OPPONENT = "00000000-0000-4000-8000-0000000000a3";
const candidates = [
  { playerId: "00000000-0000-4000-8000-0000000000c1", name: "Nia Patel" },
  { playerId: "00000000-0000-4000-8000-0000000000c2", name: "Sam Lee" },
  { playerId: "00000000-0000-4000-8000-0000000000c3", name: "Tom Reed" },
];

const meta = {
  title: "Match/SubstitutesCard",
  component: SubstitutesCard,
  args: {
    gameId: "00000000-0000-4000-8000-000000000009",
    playerId: YOU,
    named: [],
    replaceable: [{ playerId: YOU, name: "Alex Hart" }],
    candidates,
  },
} satisfies Meta<typeof SubstitutesCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Singles: the Player can't make it, and picks who plays for them. */
export const ForYou: Story = {
  play: async ({ canvas }) => {
    const card = canvas.getByRole("region", { name: "Subs" });
    await expect(card).toHaveTextContent("Someone from the club can play this game for you.");
    await userEvent.click(canvas.getByRole("button", { name: "Pick a sub" }));
    // Only one Player it could be: no question of who can't play.
    await expect(canvas.queryByRole("group", { name: "Who can't play?" })).toBeNull();
    const box = canvas.getByRole("combobox", { name: "Who's playing for you?" });
    await userEvent.type(box, "sa");
    await expect(canvas.getByRole("option", { name: "Sam Lee" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Save the sub" })).toBeVisible();
  },
};

/** Doubles: either of the pair can't make it, so they say which. They start as the one who can't. */
export const Doubles: Story = {
  args: {
    replaceable: [
      { playerId: YOU, name: "Alex Hart" },
      { playerId: PARTNER, name: "Bea Moss" },
    ],
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Pick a sub" }));
    const group = canvas.getByRole("group", { name: "Who can't play?" });
    await expect(within(group).getByRole("radio", { name: "Alex Hart (you)" })).toBeChecked();
    await expect(within(group).getByRole("radio", { name: "Bea Moss" })).not.toBeChecked();
    await expect(canvas.getByRole("combobox", { name: "Who's playing instead?" })).toBeVisible();
  },
};

/** A sub is in for the partner: shown, and the pair can take them out or change who plays for the other. */
export const WithASub: Story = {
  args: {
    named: [{ replacedPlayerId: PARTNER, replaced: "Bea Moss", substitute: "Sam Lee", canRemove: true }],
    replaceable: [
      { playerId: YOU, name: "Alex Hart" },
      { playerId: PARTNER, name: "Bea Moss" },
    ],
  },
  play: async ({ canvas }) => {
    const subs = canvas.getByRole("list", { name: "Subs in this game" });
    await expect(subs).toHaveTextContent("Sam Lee, sub for Bea Moss");
    await expect(canvas.getByRole("button", { name: "Take out Sam Lee, sub for Bea Moss" })).toBeVisible();
  },
};

/** The League's manager: for either side, acting as no Player, with nobody picked to start. */
export const Manager: Story = {
  args: {
    playerId: null,
    named: [{ replacedPlayerId: OPPONENT, replaced: "Cara Diaz", substitute: "Tom Reed", canRemove: true }],
    replaceable: [
      { playerId: YOU, name: "Alex Hart" },
      { playerId: OPPONENT, name: "Cara Diaz" },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Subs" })).toHaveTextContent(
      "Someone from the club can play this game for a player who can't make it.",
    );
    await expect(canvas.getByRole("button", { name: "Take out Tom Reed, sub for Cara Diaz" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Pick a sub" }));
    for (const radio of canvas.getAllByRole("radio")) {
      await expect(radio).not.toBeChecked();
    }
  },
};

/** Subs turned off with one already in: it still plays, and can be taken out, but nobody new is named. */
export const SubsOff: Story = {
  args: {
    named: [{ replacedPlayerId: YOU, replaced: "Alex Hart", substitute: "Sam Lee", canRemove: true }],
    replaceable: [],
    candidates: null,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Subs in this game" })).toHaveTextContent("Sam Lee, sub for Alex Hart");
    await expect(canvas.queryByRole("combobox")).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Pick a sub" })).toBeNull();
  },
};
