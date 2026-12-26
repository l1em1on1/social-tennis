import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

interface StateProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: StateProps): ReactNode {
  return (
    <div className="flex flex-col items-center gap-2 rounded-md border border-dashed border-accent bg-surface-muted px-4 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {description && <p className="max-w-xs text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** `role="alert"`, so a screen reader announces it on arrival. */
export function ErrorState({ title, description, action }: StateProps): ReactNode {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-md border border-danger bg-danger-muted px-4 py-4">
      <p className="font-semibold text-danger">{title}</p>
      {description && <p className="text-sm text-fg">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

const doneTones = {
  neutral: "border-border bg-surface-muted",
  success: "border-success bg-success-muted",
  accent: "border-accent bg-accent-muted",
};

/**
 * `role="status"`, so a screen reader says it without breaking in. The accent
 * `tone` is for the reader's own place. `compact` is for inside a Card.
 */
export function DoneState({
  tone = "neutral",
  compact = false,
  children,
}: {
  tone?: keyof typeof doneTones;
  compact?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <p role="status" className={cx("rounded-md border", doneTones[tone], compact ? "px-3 py-2" : "px-4 py-3", "text-sm")}>
      {children}
    </p>
  );
}
