import type { ReactNode } from "react";
import type { DrawPlace } from "@/lib/social";

export function Name({ place, hint = null }: { place: Pick<DrawPlace, "name" | "guest" | "empty">; hint?: string | null }): ReactNode {
  return place.empty ? (
    <span className="flex flex-col leading-tight">
      <span>Empty place</span>
      {/* The space starts the second line, so the words read as two, as they're seen (axe, label-content-name-mismatch). */}
      {hint && <span className="text-xs font-medium"> {hint}</span>}
    </span>
  ) : (
    <span className="break-words">
      {place.name}
      {place.guest && (
        <>
          {" "}
          <span className="rounded-full border border-current px-1.5 text-[0.6875rem] font-semibold whitespace-nowrap">Guest</span>
        </>
      )}
    </span>
  );
}

/** Starts with the words shown (WCAG 2.5.3). */
export const spoken = (name: string | null, guest: boolean, hint = ""): string =>
  !name ? `Empty place: ${hint}` : guest ? `${name} Guest` : name;
