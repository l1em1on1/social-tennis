import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { allModes } from "../../../.storybook/modes";
import { BottomNav } from "./bottom-nav";

const meta = {
  title: "Shell/BottomNav",
  component: BottomNav,
  args: { keys: ["home", "leagues", "socials", "profiles"] },
  parameters: {
    nextjs: { navigation: { pathname: "/" } },
    // A phone's bar of tabs, and from md a top bar (#225).
    chromatic: { modes: { light: allModes.light, dark: allModes.dark, desktop: allModes.desktop } },
  },
  decorators: [
    // The nav is fixed to the bottom of the screen. A transform makes this box
    // its containing block, so it sits here and the snapshot has a height.
    (Story) => (
      <div className="relative h-20 transform-[translateZ(0)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof BottomNav>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Player: Story = {};

/** On a social's week (#15): the Socials tab is the current one. */
export const OnSocials: Story = {
  parameters: { nextjs: { navigation: { pathname: "/socials/00000000-0000-4000-8000-000000510001/weeks/2026-11-26" } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Socials" })).toHaveAttribute("aria-current", "page");
  },
};

export const Manager: Story = {
  args: { keys: ["home", "leagues", "socials", "profiles", "manage"] },
  parameters: { nextjs: { navigation: { pathname: "/manage/leagues/1" } } },
};

/** Six tabs, the most anyone has (#15): each at least 44px wide on a 360px phone. */
export const Admin: Story = {
  args: { keys: ["home", "leagues", "socials", "profiles", "manage", "admin"] },
  parameters: { nextjs: { navigation: { pathname: "/admin" } } },
  play: async ({ canvas }) => {
    const links = canvas.getAllByRole("link");
    await expect(links.map((link) => link.textContent)).toEqual(["Home", "Leagues", "Socials", "Profiles", "Manage", "Admin"]);
    for (const link of links) {
      await expect(link.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
    }
  },
};
