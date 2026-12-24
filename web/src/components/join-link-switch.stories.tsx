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

/** Off asks first, and says the link shared is gone for good. */
export const AsksBeforeOff: Story = {
  beforeEach: () => scriptApi({ "DELETE /clubs/{clubId}/join-link": { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await expect(canvas.getByRole("dialog", { name: "Turn off the join link?" })).toHaveTextContent(/stops working for good/);
    await expect(apiCall).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: "Turn it off" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(`/manage/clubs/${CLUB}`));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/clubs/{clubId}/join-link", PATH);
  },
};

/** Closed without an answer, nothing's sent and the link stays on. */
export const ChangesTheirMind: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await userEvent.click(canvas.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(canvas.queryByRole("dialog")).toBeNull());
    await expect(canvas.getByRole("switch")).toBeChecked();
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

/** On takes one tap. */
export const TurnsOnAtATap: Story = {
  args: { on: false },
  beforeEach: () => scriptApi({ "PUT /clubs/{clubId}/join-link": { status: 200, body: { code: "AbCdEfGhIjKlMnOpQrStUv" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("switch"));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/join-link", PATH));
  },
};
