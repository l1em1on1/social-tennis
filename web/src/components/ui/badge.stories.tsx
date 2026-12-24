import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ResultStatusBadge } from "../result-status-badge";
import { Badge, type BadgeTone } from "./badge";

const tones: BadgeTone[] = ["neutral", "accent", "success", "warning", "danger", "info", "court"];

const meta = { title: "UI/Badge", component: Badge } satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Tones: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { children: "" },
  render: () => (
    <div className="flex flex-wrap gap-2">
      {tones.map((tone) => (
        <Badge key={tone} tone={tone}>
          {tone}
        </Badge>
      ))}
    </div>
  ),
};

/** A dashed edge in each tone's own colour, for something missing: an empty place in a draw. */
export const Dashed: Story = {
  args: { children: "" },
  render: () => (
    <div className="flex flex-wrap gap-2">
      {tones.map((tone) => (
        <Badge key={tone} tone={tone} dashed>
          {tone}
        </Badge>
      ))}
    </div>
  ),
};

/** Where a Game's result stands (CONTEXT.md: Game, Score, Retirement, Walkover, Void). */
export const ResultStatuses: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { children: "" },
  render: () => (
    <div className="flex flex-wrap gap-2">
      {(["played", "retirement", "walkover", "void", "pending"] as const).map((status) => (
        <ResultStatusBadge key={status} status={status} />
      ))}
    </div>
  ),
};
