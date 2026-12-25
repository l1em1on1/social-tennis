import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";

interface CardProps extends Omit<ComponentProps<"section">, "title"> {
  title?: ReactNode;
  /** Right-aligned header slot, e.g. a Badge or a link. */
  aside?: ReactNode;
}

/** A block of a page, with its title on a band and, beside it, an `aside` such as a button. */
export function Card({ title, aside, className, children, ...props }: CardProps): ReactNode {
  return (
    // Nothing clips it: a list a field in it opens can run past its edge.
    <section className={cx("rounded-md bg-surface p-4 shadow-card", className)} {...props}>
      {(title || aside) && (
        // The title on the court's blue, ruled with a white line like a court's. Focus on anything on it shows in the
        // ball's yellow, as the focus ring's usual blue is the band's own.
        <header className="-mx-4 -mt-4 mb-5 flex items-center justify-between gap-3 rounded-t-md bg-court px-4 py-2 text-court-fg shadow-[inset_0_-3px_0_#fff,0_3px_0_var(--st-court)] [&_:focus-visible]:outline-ball">
          {title && <h2 className="min-w-0 font-display text-2xl leading-tight font-extrabold break-words uppercase">{title}</h2>}
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}
