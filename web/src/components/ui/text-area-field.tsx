import type { ComponentProps, ReactNode } from "react";
import { Field, controlClasses } from "@/components/ui/field";
import { cx } from "@/lib/cx";

export function TextAreaField({
  id,
  label,
  hint,
  error,
  ...props
}: { id: string; label: string; hint?: string; error?: string } & Omit<ComponentProps<"textarea">, "className" | "id">): ReactNode {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      {(control) => <textarea rows={3} {...control} {...props} className={cx(controlClasses, "py-2")} />}
    </Field>
  );
}
