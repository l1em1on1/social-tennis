"use client";

import { useActionState, type ReactNode } from "react";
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
  /** They want another email, so ask for the address, though the last one's code may still come. */
  readonly again?: boolean;
  readonly problem?: Problem;
}

/** What trying the emailed code came to, when it didn't sign them in. */
export interface CodeState {
  readonly problem?: Problem;
}

interface Props {
  /** Asks for the email. An `again` field goes back to asking for the address instead, and `have-code` to the code. */
  action: (state: SignInState, formData: FormData) => Promise<SignInState>;
  codeAction: CodeFormProps["action"];
  /** This browser asked for an email that may still be good, before the page was opened again. */
  awaitingCode: boolean;
  /** From a Club join link: its code goes with the request, so the emailed link brings them back to it. */
  join?: string;
  /** Why they're here, when a sign-in link didn't work. The last request's own problem shows in its place. */
  problem?: Problem;
}

/**
 * Asks for a sign-in link, then says where it went and takes the email's code, or says why it didn't go. Both come
 * back as the action's state, never in the page's address: there a browser's history, a proxy's log or a shared
 * screenshot would keep the email address, and a reload would repeat an error a later try got past. It shows without
 * JavaScript too: React renders a Server Function's answer into the page the form's post gets back (React docs,
 * `useActionState`).
 */
export function SignInForm({ action, codeAction, awaitingCode, join, problem: arrivedWith }: Props): ReactNode {
  const [state, formAction] = useActionState(action, {});
  const problem = state.problem ?? arrivedWith;

  if (state.sentTo || (awaitingCode && !state.again && !state.problem)) {
    return (
      <Card title="Check your email">
        <p role="status" className="text-fg-muted">
          We&apos;ve sent a sign-in link
          {state.sentTo && (
            <>
              {" "}
              to <strong className="text-fg">{state.sentTo}</strong>
            </>
          )}
          . It works once, and only for a few minutes.
        </p>
        <CodeForm action={codeAction} join={join} />
        <p className="mt-4 text-fg-muted">
          Can&apos;t see it? Look in your junk or spam folder. If it&apos;s there, mark it as not junk, so the next one is easier to find.
        </p>
        <form action={formAction} className="mt-4">
          <SubmitButton name="again" value="yes" variant="secondary" fullWidth>
            Ask for a new email
          </SubmitButton>
        </form>
      </Card>
    );
  }

  return (
    <>
      <form action={formAction} className="flex flex-col gap-4">
        {problem && <ErrorState title={problem.title} description={problem.description} />}
        {arrivedWith && <input type="hidden" name="after-failed-link" value="yes" />}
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
      {awaitingCode && (
        <form action={formAction}>
          <SubmitButton name="have-code" value="yes" variant="secondary" fullWidth>
            I have a code
          </SubmitButton>
        </form>
      )}
    </>
  );
}

interface CodeFormProps {
  action: (state: CodeState, formData: FormData) => Promise<CodeState>;
  join?: string;
}

/** Signs in with the email's code, here: the link opens in the phone's browser, which an installed app isn't. */
function CodeForm({ action, join }: CodeFormProps): ReactNode {
  const [{ problem }, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="mt-4 flex flex-col gap-4">
      {problem && <ErrorState title={problem.title} description={problem.description} />}
      {join && <input type="hidden" name="join" value={join} />}
      <Field id="code" label="Code from the email" hint="Tap the link in the email, or type its code here.">
        {(control) => <Input {...control} name="code" required inputMode="numeric" autoComplete="one-time-code" />}
      </Field>
      <SubmitButton fullWidth pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}
