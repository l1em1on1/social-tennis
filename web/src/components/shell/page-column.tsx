import type { ReactNode } from "react";

/**
 * For a page that reads best as one column, such as a form, the Match screen or
 * Profiles. Pages that use the width (Home, Manage, the ladder) lay out their
 * own columns instead.
 */
export function PageColumn({ children }: { children: ReactNode }): ReactNode {
  return <div className="flex flex-col gap-4 md:mx-auto md:w-full md:max-w-2xl">{children}</div>;
}
