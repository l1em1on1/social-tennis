import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { SocialManagers } from "./social-managers";

const JO = { userId: "00000000-0000-4000-8000-0000000000a6", name: "Jo Bennett", email: "jo.bennett@example.com" };
const NIA = { userId: "00000000-0000-4000-8000-0000000000a9", names: ["Nia Brooks"], email: "nia.brooks@example.com" };
const MANAGER = "00000000-0000-4000-8000-0000000000a1";

const meta = {
  title: "Socials/SocialManagers",
  component: SocialManagers,
  args: {
    social: {
      id: "00000000-0000-4000-8000-000000000051",
      name: "Thursday Club Night",
      clubName: "Riverside Tennis Club",
      ended: false,
      managers: [JO],
      runsClub: true,
    },
    couldRun: [NIA],
    viewerId: MANAGER,
  },
} satisfies Meta<typeof SocialManagers>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's manager (#15): who runs it, with emails, taken back with a tap, and given to another Social manager. */
export const ClubManager: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Managers of Thursday Club Night" })).toHaveTextContent("jo.bennett@example.com");
    await expect(canvas.getByRole("button", { name: "Take Thursday Club Night back from Jo Bennett" })).toBeVisible();
    await expect(canvas.getByRole("option", { name: "Nia Brooks (nia.brooks@example.com)" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Give them the social" })).toBeVisible();
  },
};

/** No Social managers to give it to yet: the Club's manager makes one on Manage first. */
export const NoneToGive: Story = {
  args: {
    social: {
      id: "00000000-0000-4000-8000-000000000051",
      name: "Thursday Club Night",
      clubName: "Riverside Tennis Club",
      ended: false,
      managers: [],
      runsClub: true,
    },
    couldRun: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Run by the club's managers.")).toBeVisible();
    await expect(canvas.getByText(/has no social managers to give it to/)).toBeVisible();
  },
};

/**
 * One of its own Social managers (#341): who else runs it by name only, given to another Social manager for when
 * they're away, and taken from the others, never from themselves.
 */
export const SocialManager: Story = {
  args: {
    social: {
      id: "00000000-0000-4000-8000-000000000051",
      name: "Thursday Club Night",
      clubName: "Riverside Tennis Club",
      ended: false,
      managers: [
        { ...JO, email: null },
        { userId: "00000000-0000-4000-8000-0000000000b2", name: "Sam Okafor", email: null },
      ],
      runsClub: false,
    },
    couldRun: [{ ...NIA, email: null }],
    viewerId: JO.userId,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Those who run this social, beside the club's managers.")).toBeVisible();
    await expect(canvas.queryByText("jo.bennett@example.com")).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Take Thursday Club Night back from Jo Bennett" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Take Thursday Club Night back from Sam Okafor" })).toBeVisible();
    await expect(canvas.getByRole("option", { name: "Nia Brooks" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Give them the social" })).toBeVisible();
  },
};
