"use client";
import { signInWords } from "@/words/sign-in";

import { useActionState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { ErrorState } from "@/components/ui/states";
import { SubmitButton } from "@/components/ui/submit-button";

export interface Problem {
  readonly title: string;
  readonly description: string;
}

export interface SignInState {
  readonly sentTo?: string;
  /** They want another email, so ask for the address, though the last one's code may still come. */
  readonly again?: boolean;
  readonly problem?: Problem;
}

export interface CodeState {
  readonly problem?: Problem;
}

interface Props {
  /**
   * An `again` field goes back to asking for the address instead, and
   * `have-code` to the code.
   */
  action: (state: SignInState, formData: FormData) => Promise<SignInState>;
  codeAction: CodeFormProps["action"];
  /**
   * This browser asked for an email that may still be good, before the page was
   * opened again.
   */
  awaitingCode: boolean;
  /**
   * From a Club join link: its code goes with the request, so the emailed link
   * brings them back to it.
   */
  join?: string;
  /** The last request's own problem shows in its place. */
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
      <Card title={signInWords.checkInbox}>
        <p role="status" className="text-fg-muted">
          {signInWords.sent}
          {state.sentTo && (
            <>
              {" "}
              {signInWords.to}
              <strong className="text-fg">{state.sentTo}</strong>
            </>
          )}
          {signInWords.once}
        </p>
        <CodeForm action={codeAction} join={join} />
        <p className="mt-4 text-fg-muted">{signInWords.spam}</p>
        <form action={formAction} className="mt-4">
          <SubmitButton name="again" value="yes" variant="secondary" fullWidth>
            {signInWords.again}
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
            <p className="text-fg-muted">{signInWords.join}</p>
          </>
        )}
        <Field id="email" label={signInWords.email} hint={signInWords.emailHint}>
          {(control) => <Input {...control} name="email" type="email" required autoComplete="email" placeholder={signInWords.example} />}
        </Field>
        <SubmitButton fullWidth pendingLabel={signInWords.sending}>
          {signInWords.request}
        </SubmitButton>
      </form>
      {awaitingCode && (
        <form action={formAction}>
          <SubmitButton name="have-code" value="yes" variant="secondary" fullWidth>
            {signInWords.haveCode}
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

/**
 * The email's link opens in the phone's browser, which an installed app isn't.
 */
function CodeForm({ action, join }: CodeFormProps): ReactNode {
  const [{ problem }, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="mt-4 flex flex-col gap-4">
      {problem && <ErrorState title={problem.title} description={problem.description} />}
      {join && <input type="hidden" name="join" value={join} />}
      <Field id="code" label={signInWords.code} hint={signInWords.codeHint}>
        {(control) => <Input {...control} name="code" required inputMode="numeric" autoComplete="one-time-code" />}
      </Field>
      <SubmitButton fullWidth pendingLabel={signInWords.signingIn}>
        {signInWords.signIn}
      </SubmitButton>
    </form>
  );
}
