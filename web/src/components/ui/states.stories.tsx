import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button";
import { DoneState, EmptyState, ErrorState, Skeleton, SkeletonGroup } from "./states";

const meta = {
  title: "UI/States",
  component: EmptyState,
  args: { title: "No clubs yet", description: "Create the club so players can ask to join it." },
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const EmptyWithAction: Story = { args: { action: <Button>Create a club</Button> } };

export const ErrorMessage: Story = {
  render: () => (
    <ErrorState
      title="That search didn't work"
      description="Search with letters, numbers, spaces and punctuation."
      action={<Button variant="secondary">Try again</Button>}
    />
  ),
};

/** Each tone, and the compact box a Card holds. */
export const Done: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <DoneState>Got it! Your game&apos;s in, score and all.</DoneState>
      <DoneState tone="success">Done! They stay, and nothing waits on the close for them.</DoneState>
      <DoneState tone="accent">
        You&apos;re in <strong>Division 2</strong>. You play <strong>Jo Bennett and Nia Brooks</strong> by 30 Jun 2026: arrange each game
        between you.
      </DoneState>
      <DoneState tone="success" compact>
        Done! Players can bring in a sub now.
      </DoneState>
    </div>
  ),
};

export const Loading: Story = {
  render: () => (
    <SkeletonGroup>
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
    </SkeletonGroup>
  ),
};
