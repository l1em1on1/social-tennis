import { navigationWords } from "@/words/navigation";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { BottomNav } from "./bottom-nav";

const meta = {
  title: "Shell/BottomNav",
  component: BottomNav,
  args: { keys: ["home", "leagues", "socials", "profiles"] },
  parameters: {
    nextjs: { navigation: { pathname: "/" } },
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

export const OnSocials: Story = {
  parameters: { nextjs: { navigation: { pathname: "/socials/00000000-0000-4000-8000-000000510001/weeks/2026-11-26" } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: navigationWords.socials })).toHaveAttribute("aria-current", "page");
  },
};

export const Manager: Story = {
  args: { keys: ["home", "leagues", "socials", "profiles", "manage"] },
  parameters: { nextjs: { navigation: { pathname: "/manage/leagues/1" } } },
};

export const Admin: Story = {
  args: { keys: ["home", "leagues", "socials", "profiles", "manage", "admin"] },
  parameters: { nextjs: { navigation: { pathname: "/admin" } } },
  play: async ({ canvas }) => {
    const links = canvas.getAllByRole("link");
    await expect(links.map((link) => link.textContent)).toEqual([
      navigationWords.home,
      navigationWords.leagues,
      navigationWords.socials,
      navigationWords.profiles,
      navigationWords.manage,
      navigationWords.admin,
    ]);
    for (const link of links) {
      await expect(link.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
    }
  },
};
