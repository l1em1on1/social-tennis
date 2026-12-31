import { closeWord } from "@/words/controls";
import { manageWords } from "@/words/manage";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { JoinLinkSwitch } from "./join-link-switch";

const CLUB = "00000000-0000-4000-8000-0000000000c1";
const PATH = { params: { path: { clubId: CLUB } } };

const meta = {
  title: "Manage/JoinLinkSwitch",
  component: JoinLinkSwitch,
  args: { clubId: CLUB, on: true },
} satisfies Meta<typeof JoinLinkSwitch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AsksBeforeOff: Story = {
  beforeEach: () => scriptApi({ "DELETE /clubs/{clubId}/join-link": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await expect(canvas.getByRole("dialog", { name: manageWords.offTitle })).toHaveTextContent(manageWords.offHint);
    await expect(apiCall).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: manageWords.off }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(`/manage/clubs/${CLUB}`));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/clubs/{clubId}/join-link", PATH);
  },
};

export const ChangesTheirMind: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await userEvent.click(canvas.getByRole("button", { name: closeWord }));
    await waitFor(() => expect(canvas.queryByRole("dialog")).toBeNull());
    await expect(canvas.getByRole("switch")).toBeChecked();
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

export const TurnsOnAtATap: Story = {
  args: { on: false },
  beforeEach: () => scriptApi({ "PUT /clubs/{clubId}/join-link": { status: 200, body: { code: "AbCdEfGhIjKlMnOpQrStUv" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/join-link", PATH));
  },
};
