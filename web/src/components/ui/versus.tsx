import type { ReactNode } from "react";

/**
 * Who plays whom, wherever a Game is listed or titled: the second side starts a line of its own at the "v", so a name
 * never breaks across it. With nobody to name first, it's the "v" line alone. Read out as "Ann & Bob v Cat & Dan".
 */
export function Versus({ sides: [first, second] }: { sides: readonly [first: ReactNode, second: ReactNode] }): ReactNode {
  return (
    <>
      {first && <span className="block">{first} </span>}
      <span className="block">v {second}</span>
    </>
  );
}
