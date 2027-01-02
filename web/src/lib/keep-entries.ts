import type { FormEvent } from "react";

/**
 * For a form's `onReset`: React resets a form once its action finishes (react.dev, "<form>"), a refused save's too. That
 * empties its uncontrolled fields, and puts a radio or checkbox back to its first value even when it's controlled, so the
 * form would send something other than it shows. With uncontrolled fields, key the form by what's saved, so a save starts
 * it afresh.
 */
export const keepEntries = (event: FormEvent<HTMLFormElement>): void => event.preventDefault();
