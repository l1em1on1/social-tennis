import { searchWord } from "@/words/controls";
import { cx } from "@/lib/cx";
import type { ReactNode } from "react";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

interface SearchFormProps {
  /** Opened with the text as its `q` parameter. */
  action: string;
  /** Unique on the page. */
  id: string;
  label: string;
  hint?: string;
  defaultValue?: string;
  maxLength?: number;
  /** On a wide screen, the box, its filters and the button side by side. */
  oneRow?: boolean;
  children?: ReactNode;
}

/**
 * A GET form through `next/form`, so a search is a URL (`?q=`): it survives a
 * reload, and paging links can keep it. The button goes under the box: beside
 * it, on a phone, it would leave an email address too little room.
 */
export function SearchForm({ action, id, label, hint, defaultValue, maxLength, oneRow = false, children }: SearchFormProps): ReactNode {
  return (
    <Form
      action={action}
      role="search"
      className={cx(
        "flex flex-col gap-4",
        oneRow && "lg:grid lg:auto-cols-fr lg:grid-flow-col lg:items-start lg:[&>:first-child]:col-span-2",
      )}
    >
      <Field id={id} label={label} hint={hint}>
        {(control) => <Input {...control} type="search" name="q" defaultValue={defaultValue} maxLength={maxLength} autoComplete="off" />}
      </Field>
      {children}
      {/* In one row, level with the boxes: below the height of their labels. */}
      <div className={cx(oneRow && "lg:pt-6.5")}>
        <Button type="submit" variant="secondary" fullWidth>
          {searchWord}
        </Button>
      </div>
    </Form>
  );
}
