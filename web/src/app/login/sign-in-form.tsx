"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";

/** Why a try didn't work, in the words the form shows. */
export interface Problem {
  readonly title: string;
  readonly description: string;
}

/** What asking for a sign-in link came to: the address it went to, or why it didn't go. */
export interface SignInState {
  readonly sentTo?: string;
  readonly problem?: Problem;
}

interface Props {
  action: (state: SignInState, formData: FormData) => Promise<SignInState>;
  /** From a Club join link: its code goes with the request, so the emailed link brings them back to it. */
  join?: string;
  /** Why they're here, when a sign-in link didn't work. The last request's own problem shows in its place. */
  problem?: Problem;
}

/**
 * Asks for a sign-in link, then says where it went, or why it didn't go. Both come back as the action's state, never
 * in the page's address: there a browser's history, a proxy's log or a shared screenshot would keep the email
 * address, and a reload would repeat an error a later try got past. It shows without
 * JavaScript too: React renders a Server Function's answer into the page the form's post gets back (React docs,
 * `useActionState`).
 */
export function SignInForm({ action, join, problem: arrivedWith }: Props) {
  const [state, formAction] = useActionState(action, {});
  const problem = state.problem ?? arrivedWith;

  if (state.sentTo) {
    return (
      <div role="status">
        <Card title="Check your email">
          <p className="text-fg-muted">
            We&apos;ve sent a sign-in link to <strong className="text-fg">{state.sentTo}</strong>. It works once, and only for a few
            minutes.
          </p>
          <p className="mt-3 text-fg-muted">
            Can&apos;t see it? Look in your junk or spam folder. If it&apos;s there, mark it as not junk, so the next one is easier to find.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {problem && <ErrorState title={problem.title} description={problem.description} />}
      {join && (
        <>
          <input type="hidden" name="join" value={join} />
          <p className="text-fg-muted">Sign in first, then you can ask to join the club.</p>
        </>
      )}
      <Field id="email" label="Email address" hint="We'll email you a link to sign in. No password needed.">
        {(control) => <Input {...control} name="email" type="email" required autoComplete="email" placeholder="you@example.com" />}
      </Field>
      <SubmitButton fullWidth pendingLabel="Sending…">
        Email me a sign-in link
      </SubmitButton>
    </form>
  );
}
