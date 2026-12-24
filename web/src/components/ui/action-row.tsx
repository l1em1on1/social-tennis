import type { ReactNode } from "react";

/**
 * A row of a list about someone or something, with what can be done to it at the end: icon buttons that show their
 * word, as an icon alone doesn't say enough on a phone. A `mark` goes before the name, so the names line up. For a row that
 * opens something, `LinkRow`.
 */
export function ActionRow({
  mark,
  title,
  children,
  actions,
}: {
  mark?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}): ReactNode {
  return (
    <li className="flex min-h-12 items-center gap-3 py-2">
      {mark}
      <div className="min-w-0 flex-1">
        <div className="font-medium break-words">{title}</div>
        <div className="text-sm break-words text-fg-muted">{children}</div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </li>
  );
}
