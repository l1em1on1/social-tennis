import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { SubstitutesCard } from "./substitutes-card";
import { subWords } from "@/words/game";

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

export const ForYou: Story = {
  play: async ({ canvas }) => {
    const card = canvas.getByRole("region", { name: subWords.label });
    await expect(card).toHaveTextContent(subWords.intro.forYou);
    await userEvent.click(canvas.getByRole("button", { name: subWords.pick }));
    // Only one Player it could be: no question of who can't play.
    await expect(canvas.queryByRole("group", { name: subWords.whoCant })).toBeNull();
    const box = canvas.getByRole("combobox", { name: subWords.who.forYou });
    await userEvent.type(box, "sa");
    await expect(canvas.getByRole("option", { name: "Sam Lee" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: subWords.submit })).toBeVisible();
  },
};

export const Doubles: Story = {
  args: {
    replaceable: [
      { playerId: YOU, name: "Alex Hart" },
      { playerId: PARTNER, name: "Bea Moss" },
    ],
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: subWords.pick }));
    const group = canvas.getByRole("group", { name: subWords.whoCant });
    await expect(within(group).getByRole("radio", { name: subWords.you("Alex Hart") })).toBeChecked();
    await expect(within(group).getByRole("radio", { name: "Bea Moss" })).not.toBeChecked();
    await expect(canvas.getByRole("combobox", { name: subWords.who.instead })).toBeVisible();
  },
};

export const WithASub: Story = {
  args: {
    named: [{ replacedPlayerId: PARTNER, replaced: "Bea Moss", substitute: "Sam Lee", canRemove: true }],
    replaceable: [
      { playerId: YOU, name: "Alex Hart" },
      { playerId: PARTNER, name: "Bea Moss" },
    ],
  },
  play: async ({ canvas }) => {
    const subs = canvas.getByRole("list", { name: subWords.named });
    await expect(subs).toHaveTextContent(`Sam Lee, ${subWords.subFor("Bea Moss")}`);
    await expect(
      canvas.getByRole("button", { name: subWords.takeOut.label({ substitute: "Sam Lee", replaced: "Bea Moss" }) }),
    ).toBeVisible();
  },
};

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
    await expect(canvas.getByRole("region", { name: subWords.label })).toHaveTextContent(subWords.intro.forAnyone);
    await expect(
      canvas.getByRole("button", { name: subWords.takeOut.label({ substitute: "Tom Reed", replaced: "Cara Diaz" }) }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: subWords.pick }));
    for (const radio of canvas.getAllByRole("radio")) {
      await expect(radio).not.toBeChecked();
    }
  },
};

export const SubsOff: Story = {
  args: {
    named: [{ replacedPlayerId: YOU, replaced: "Alex Hart", substitute: "Sam Lee", canRemove: true }],
    replaceable: [],
    candidates: null,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: subWords.named })).toHaveTextContent(`Sam Lee, ${subWords.subFor("Alex Hart")}`);
    await expect(canvas.queryByRole("combobox")).toBeNull();
    await expect(canvas.queryByRole("button", { name: subWords.pick })).toBeNull();
  },
};
