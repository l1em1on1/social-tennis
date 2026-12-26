"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { controlClasses } from "./field";

/**
 * On a phone it opens the platform picker, which beats any custom listbox for
 * reach and accessibility. Use inside a Field.
 */
export function Select({ className, children, ...props }: Omit<ComponentProps<"select">, "ref">): ReactNode {
  const ref = useRef<HTMLSelectElement>(null);
  const { value } = props;
  // React calls `form.reset()` once an action finishes. It keeps a controlled input's default in step with its value,
  // but not a select's, which would go back to the option it was first shown with.
  useEffect(() => {
    if (value === undefined) return;
    for (const option of ref.current?.options ?? []) option.defaultSelected = option.value === String(value);
  }, [value, children]);
  return (
    <select ref={ref} className={cx(controlClasses, "appearance-auto", className)} {...props}>
      {children}
    </select>
  );
}
