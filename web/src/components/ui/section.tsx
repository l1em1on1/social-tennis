import type { ReactNode } from "react";

export function Section({
  id,
  title,
  count,
  note,
  children,
}: {
  /** Unique on the page: a link to `#id` stops below the sticky header. */
  id: string;
  title: ReactNode;
  count?: number;
  note?: ReactNode;
  children: ReactNode;
}): ReactNode {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="scroll-mt-28 font-semibold">
        {title}
        {count !== undefined && ` (${count})`}
        {note && (
          <>
            {" "}
            <span className="text-sm font-normal text-fg-muted">· {note}</span>
          </>
        )}
      </h3>
      {children}
    </section>
  );
}
