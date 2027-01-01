import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Decorative: whatever shows it also says so in words or `aria-busy`. */
export function Spinner({ className }: { className?: string }): ReactNode {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={cx("shrink-0 animate-spin fill-none motion-reduce:animate-pulse [:where(&)]:size-5", className)}
    >
      <circle cx="12" cy="12" r="9" className="stroke-current opacity-25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" className="stroke-current" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
