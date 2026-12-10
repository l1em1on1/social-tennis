import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiWithSession } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { callOf, outcomeOf, replyOf, stepsOf, withNotice, type Fallback, type FormState, type Triage } from "./core";

export type { FormState, Triage } from "./core";

/**
 * Every write through the BFF (#288, ADR-0042): a server action sends it with
 * `write`, or `writeForm` for a `useActionState` form, and declares what it
 * tolerates and where it lands. The pure core (`./core.ts`) triages the reply;
 * this file runs what it decides: `revalidatePath`, `redirect`, the form's
 * state, or the error page.
 *
 * `apiWithSession()` stays the only seam: stories put a scripted client there
 * (`src/lib/api/__mocks__/`), and run the real actions through this.
 */

type Api = Awaited<ReturnType<typeof apiWithSession>>;

/** What any openapi-fetch method answers (its `FetchResponse`): `{ data, error, response }`, `data` a 2xx's body. */
type Answer<D> = { readonly data?: D; readonly error?: unknown; readonly response: Response };

/** The write itself: one call on the session's client, answered as openapi-fetch answers it. */
type Send<D> = (api: Api) => Promise<Answer<D>>;

const METHODS = new Set(["GET", "PUT", "POST", "DELETE", "PATCH"]);

/** The client `send` gets: the session's own, noting the call it makes, so an error names it from the call itself. */
function noting(api: Api, note: (call: string) => void): Api {
  return new Proxy(api, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver);
      if (typeof key !== "string" || !METHODS.has(key) || typeof value !== "function") return value;
      return (path: string, init?: { params?: { path?: Record<string, unknown> } }) => {
        note(callOf(key, path, init?.params?.path));
        return value.call(target, path, init);
      };
    },
  });
}

async function run<D>(send: Send<D>, triage: Triage<D>, form: boolean): Promise<FormState | undefined> {
  let call = "A write";
  const answer = await send(noting(await apiWithSession(), (made) => (call = made)));
  for (const step of stepsOf(outcomeOf(replyOf(answer), triage, form), triage, call)) {
    if ("refresh" in step) revalidatePath(...step.refresh);
    // Throws (Next.js docs, `redirect`): nothing after it runs, as in an action that calls it.
    else if ("redirect" in step) redirect(step.redirect);
    else if ("state" in step) return step.state;
    else throw new Error(step.fail);
  }
  return undefined;
}

/**
 * Sends a plain form's write, and lands it: a form that works without script, its refusal in the URL. It may never
 * return, since `redirect` throws: await it or return it, never inside `try` (Next.js docs, `redirect`).
 */
export async function write<D>(send: Send<D>, triage: Triage<NoInfer<D>> = {}): Promise<void> {
  await run(send, triage, false);
}

/**
 * As `write`, for a `useActionState` form, which must keep what was typed: the API's 400 messages come back as its
 * state, with nothing refreshed. Otherwise it lands as `write` does, or returns no errors.
 */
export async function writeForm<D>(send: Send<D>, triage: Triage<NoInfer<D>> = {}): Promise<FormState> {
  return (await run(send, triage, true)) ?? { errors: {} };
}

/**
 * Lands a refusal without sending anything: the form's values aren't ones the API would take, so the page says what it
 * says when the API refuses them. Pass the rule the write declares, with its code (`at(page).on(400, "name")`). It
 * never returns, since `redirect` throws: call it before the write, never inside `try`.
 */
export function refuse(rule: Fallback): never {
  redirect(withNotice(rule.to, rule.slot, rule.fallback));
}

/**
 * The ids a form names, by field, each one the API could have issued (ADR-0027, `isId`), or null if any isn't: ready
 * to go in an API path as `{ params: { path } }`.
 */
export function ids<const K extends string>(formData: FormData, ...names: K[]): Record<K, string> | null {
  const found: Partial<Record<K, string>> = {};
  for (const name of names) {
    const value = formData.get(name);
    if (!isId(value)) return null;
    found[name] = value;
  }
  return found as Record<K, string>;
}
