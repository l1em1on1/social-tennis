import type { ReactNode } from "react";

/** A page's title, one a page, in the display face (`globals.css`). A long name breaks, as any text does there. */
export function PageTitle({ children }: { children: ReactNode }): ReactNode {
  return <h1 className="text-4xl leading-none font-black">{children}</h1>;
}
