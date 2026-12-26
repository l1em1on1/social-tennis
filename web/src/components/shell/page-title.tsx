import type { ReactNode } from "react";

export function PageTitle({ children }: { children: ReactNode }): ReactNode {
  return <h1 className="text-4xl leading-none font-black">{children}</h1>;
}
