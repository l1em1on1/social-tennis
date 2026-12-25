import "server-only";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiWithSession, type Api } from "@/lib/api/server";
import { isId } from "@/lib/ids";
import { signInPath } from "@/lib/sign-in";
import {
  callOf,
  outcomeOf,
  replyOf,
  stepsOf,
  withNotice,
  type Fallback,
  type FormState,
  type Outcome,
  type Step,
  type Triage,
} from "./core";

export type { FormState, RefusalCode, Reply, Triage } from "./core";

/**
 * Every write through the BFF (ADR-0042): a server action sends it with
 * `write`, `writeForm` for a `useActionState` form, or `writeCall` for a call a
 * client component makes, and declares what it tolerates and where it lands.
 * The pure core (`./core.ts`) triages the reply; this file runs what it
 * decides: `revalidatePath`, `redirect`, the form's state, or the error page.
 * A session that has gone sends any of them to sign in, as a page load does.
 *
 * `apiWithSession()` stays the only seam: stories put a scripted client there
 * (`src/lib/api/__mocks__/`), and run the real actions through this.
 */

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

/** Sends the write, and triages the reply: what became of it, and the steps that land it. */
async function attempt<D>(send: Send<D>, triage: Triage<D>, form: boolean): Promise<{ outcome: Outcome; steps: Step[] }> {
  let call = "A write";
  const answer = await send(noting(await apiWithSession(), (made) => (call = made)));
  const outcome = outcomeOf(replyOf(answer), triage, form);
  return { outcome, steps: stepsOf(outcome, triage, call) };
}

/** Sends a write, then does what its answer calls for: refreshes pages, goes somewhere, or gives the form its new state. */
async function run<D>(send: Send<D>, triage: Triage<D>, form: boolean): Promise<FormState | undefined> {
  const { steps } = await attempt(send, triage, form);
  for (const step of steps) {
    if ("refresh" in step) revalidatePath(...step.refresh);
    // Throws (Next.js docs, `redirect`): nothing after it runs, as in an action that calls it.
    else if ("redirect" in step) redirect(step.redirect);
    else if ("signIn" in step) redirect(await signInPath());
    else if ("state" in step) return step.state;
    else throw new Error(step.fail);
  }
  return undefined;
}

/**
 * Sends a plain form's write and redirects with any refusal in the URL. It may never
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

/** What became of a write a client component called: it's saved, refused (the URL to go to), or it lost a race. */
export type Written = "saved" | { refused: string } | undefined;

/**
 * As `write`, for a client component that calls its action from a tap or a drop, rather than posting a form: what it
 * shows meanwhile is its own, so it's told what became of the write. A refusal isn't redirected but handed back, as
 * the URL with its notice, for the component to go to once it has taken back what it showed, or the action to land.
 * So is a session that has gone, as the URL to sign in at.
 */
export async function writeCall(
  send: Send<unknown>,
  triage: Pick<Triage, "refresh" | "lostRace" | "refused" | "refreshRefused"> = {},
): Promise<Written> {
  const { outcome, steps } = await attempt(send, triage, false);
  for (const step of steps) {
    if ("refresh" in step) revalidatePath(...step.refresh);
    else if ("redirect" in step) return { refused: step.redirect };
    else if ("signIn" in step) return { refused: await signInPath() };
    else if ("fail" in step) throw new Error(step.fail);
  }
  return outcome.kind === "done" ? "saved" : undefined;
}

/**
 * Lands a refusal without sending anything, where the API would refuse: a form's values it wouldn't take, or a page
 * with nothing it permits (the score form), so the page says what it says when the API refuses. Pass the rule the
 * write declares, with its code (`at(page).on(400, "name")`). It never returns, since `redirect` throws: call it before
 * the write, never inside `try`.
 */
export function refuse(rule: Fallback): never {
  redirect(withNotice(rule.to, rule.slot, rule.fallback));
}

/**
 * The ids a form names, by field, each one the API could have issued (ADR-0004, `isId`), or null if any isn't: ready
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
