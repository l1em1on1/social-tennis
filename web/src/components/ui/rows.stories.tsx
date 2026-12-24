import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, waitFor, within } from "storybook/test";
import { DivisionMark } from "../division-mark";
import { ActionRow } from "./action-row";
import { RemoveSheet } from "./remove-sheet";
import { Approve, Decline, RequestRow } from "./request-row";

const act = fn(async () => {});

/** The rows a manager acts on: who's waiting for an answer, and who can be taken off a list. */
const meta = { title: "UI/Rows", args: {} } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Waiting for an answer: Approve first, Decline quieter beside it, whatever they asked for. */
export const Requests: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => (
    <ul className="divide-y divide-border">
      {["Priya Shah", "Bartholomew Featherstonehaugh & Alexandra Constantinopoulos"].map((name) => (
        <RequestRow
          key={name}
          title={name}
          answers={
            <>
              <Approve action={act} fields={{ who: name }} label={`Approve ${name}`} />
              <Decline action={act} fields={{ who: name }} label={`Decline ${name}`} />
            </>
          }
        >
          Asked 10 Dec 2026
        </RequestRow>
      ))}
    </ul>
  ),
  play: async ({ canvas }) => {
    const [first] = canvas.getAllByRole("listitem");
    await expect(
      within(first)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Approve", "Decline"]);
  },
};

/** What can be done to each is an icon with its word. Remove asks first, and only then sends its form. */
export const Actions: Story = {
  render: () => (
    <ul className="divide-y divide-border">
      <ActionRow
        title="Jo Bennett"
        actions={
          <RemoveSheet
            label="Remove Jo Bennett as a manager of Winter Singles"
            title="Remove Jo Bennett as a manager?"
            action={act}
            fields={{ userId: "jo" }}
            confirm="Remove as a manager"
          >
            They won&apos;t run Winter Singles any more. You can give it to them again.
          </RemoveSheet>
        }
      >
        jo.bennett@example.com
      </ActionRow>
      <ActionRow title="Sam Okafor">sam.okafor@example.com</ActionRow>
    </ul>
  ),
  play: async ({ canvas, userEvent }) => {
    act.mockClear();
    await expect(canvas.getByText("Remove")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Remove Jo Bennett as a manager of Winter Singles" }));
    const sheet = canvas.getByRole("dialog", { name: "Remove Jo Bennett as a manager?" });
    await expect(act).not.toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole("button", { name: "Remove as a manager" }));
    await expect(act).toHaveBeenCalledOnce();
    await expect(sheet).not.toBeVisible();
  },
};

const other = fn(() => new Promise<void>(() => {}));

/** Two things it could do: the sheet asks which, sends that one alone, and the row shows it's working. */
export const RemoveWhich: Story = {
  render: () => (
    <ul>
      <ActionRow
        title="jo.bennett@example.com"
        actions={
          <RemoveSheet
            label="Remove a role from jo.bennett@example.com"
            title="Remove which role?"
            action={act}
            fields={{ userId: "jo" }}
            confirm="Remove as league manager"
            or={{ action: other, confirm: "Remove as social manager" }}
          >
            Give the role back, and they run the same ones again.
          </RemoveSheet>
        }
      />
    </ul>
  ),
  play: async ({ canvas, userEvent }) => {
    act.mockClear();
    other.mockClear();
    const remove = canvas.getByRole("button", { name: /^Remove a role/ });
    await userEvent.click(remove);
    await userEvent.click(canvas.getByRole("button", { name: "Remove as social manager" }));
    await waitFor(() => expect(remove).toHaveAttribute("aria-busy", "true"));
    await expect(other).toHaveBeenCalledOnce();
    await expect(act).not.toHaveBeenCalled();
  },
};

/** With a mark before each name, one of two digits included, the names line up. */
export const Marked: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => (
    <ul className="divide-y divide-border">
      {[1, 12].map((division) => (
        <ActionRow key={division} mark={<DivisionMark division={division} />} title={`Player ${division}`}>
          Joined 2 Sept 2026
        </ActionRow>
      ))}
    </ul>
  ),
  play: async ({ canvas }) => {
    const [one, twelve] = [canvas.getByText("Player 1"), canvas.getByText("Player 12")];
    await expect(one.getBoundingClientRect().left).toBe(twelve.getBoundingClientRect().left);
  },
};

/** Sent: the sheet closes, and the row's own button shows it's working until it's done. */
export const Removing: Story = {
  render: () => (
    <ul>
      <ActionRow
        title="Jo Bennett"
        actions={
          <RemoveSheet
            label="Remove Jo Bennett"
            title="Remove Jo Bennett?"
            action={() => new Promise<void>(() => {})}
            fields={{ userId: "jo" }}
            confirm="Remove from league"
          >
            They can ask to join again.
          </RemoveSheet>
        }
      />
    </ul>
  ),
  play: async ({ canvas, userEvent }) => {
    const remove = canvas.getByRole("button", { name: "Remove Jo Bennett" });
    await userEvent.click(remove);
    await userEvent.click(canvas.getByRole("button", { name: "Remove from league" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(remove).toBeDisabled());
    await expect(remove).toHaveAttribute("aria-busy", "true");
  },
};
