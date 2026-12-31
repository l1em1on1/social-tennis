import { searchWord } from "@/words/controls";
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
  children?: ReactNode;
}

/**
 * A GET form through `next/form`, so a search is a URL (`?q=`): it survives a
 * reload, and paging links can keep it. The button goes under the box: beside
 * it, on a phone, it would leave an email address too little room.
 */
export function SearchForm({ action, id, label, hint, defaultValue, maxLength, children }: SearchFormProps): ReactNode {
  return (
    <Form action={action} role="search" className="flex flex-col gap-4">
      <Field id={id} label={label} hint={hint}>
        {(control) => <Input {...control} type="search" name="q" defaultValue={defaultValue} maxLength={maxLength} autoComplete="off" />}
      </Field>
      {children}
      <Button type="submit" variant="secondary" fullWidth>
        {searchWord}
      </Button>
    </Form>
  );
}
