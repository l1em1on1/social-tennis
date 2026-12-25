/**
 * The pure core of every write through the BFF (ADR-0042): the notices a
 * page can be sent back with, and the triage of the API's reply, from the reply
 * to an outcome to the steps that land it. `./index.ts` runs those steps.
 *
 * Nothing here touches a request, imports `next/*` or uses the `@/` alias, so
 * it reads the same from a page, a server action, or a story.
 */

import type { components } from "../api/schema";

/** Why the API refused a write (ADR-0017): the `type` of its answer. */
export type RefusalCode = components["schemas"]["RefusalCode"];

/** Why the web says a write was refused, where the API's answer has no code of its own, or the form was never sent. */
type OwnCode =
  | "admin-kept"
  | "changed"
  | "conflict"
  | "email"
  | "file"
  | "game"
  | "games"
  | "gone"
  | "guest"
  | "invalid"
  | "level"
  | "name"
  | "not-member"
  | "partner-gone"
  | "pick"
  | "player"
  | "time"
  | "user-kept"
  | "who";

/** The one query parameter a write lands with: `?notice=<slot>.<code>`. */
const NOTICE = "notice";

/** What a page is sent back with: why a write was refused, or what it did. */
type Kind = "refused" | "done";
const KINDS = ["refused", "done"] as const satisfies readonly Kind[];

/** The words of every code a slot shows, by kind. A code is sent only if it has words here. */
export type Words = { readonly [K in Kind]?: Readonly<Record<string, unknown>> };

type Table<W, K extends Kind> = W extends { readonly [k in K]: infer T } ? T : Record<never, never>;
type Code<W, K extends Kind> = Extract<keyof Table<W, K>, string>;

/** A slot's refusals are the API's, or the web's own: words for any other code, a misspelt one say, don't compile. */
type Sendable<W extends Words> = {
  readonly refused?: { readonly [C in Code<W, "refused">]: C extends RefusalCode | OwnCode ? unknown : never };
};

/** A notice as a page reads it: its kind, its code, and the words declared for it. */
export type Notice<W> = {
  [K in Kind]: { [C in Code<W, K>]: { readonly kind: K; readonly code: C; readonly words: Table<W, K>[C] } }[Code<W, K>];
}[Kind];

/** A page's query, as Next.js hands it to the page (`await searchParams`). */
export type Query = Readonly<Record<string, string | string[] | undefined>>;

/**
 * A refusal rule: a reply with this status lands on `to`, with its notice. The code is the API's `type` when it's one
 * of `types` (ADR-0017), or else `fallback`, a web name for a refusal with no words of its own; with neither, the rule
 * doesn't match.
 */
interface Refusal {
  readonly status: number;
  readonly to: string;
  readonly slot: string;
  readonly types: readonly string[];
  readonly fallback?: string;
}

/**
 * A refusal rule with a code of its own, for a refusal with no words of the API's. A form whose values the API
 * wouldn't take lands on it without asking (`refuse`), saying what the API's refusal would.
 */
export interface Fallback extends Refusal {
  readonly fallback: string;
}

/** Where a write that went through lands, and what it says there. A lost race lands there too, saying nothing. */
interface Land {
  readonly to: string;
  readonly slot: string;
  readonly code: string;
}

/** A slot's notices on one page: the rules that send a page there (`on`, `done`). */
export interface Landing<W> {
  /** Refused with `status`: the API's `type` when the slot has words for it, or else `fallback`. */
  on(status: number, fallback: Code<W, "refused">): Fallback;
  /** Refused with `status`, and only for the API's `type`s the slot has words for, or only these of them. */
  on(status: number, only?: readonly Code<W, "refused">[]): Refusal;
  /** Went through: this page says so. */
  done(code: Code<W, "done">): Land;
}

/** The notices of one slot: a place on a page that says what became of a write. */
interface Notices<S extends string, W extends Words> {
  readonly slot: S;
  readonly words: W;
  /** The page a write lands on: its path, with any query of its own. */
  at(to: string): Landing<W>;
  /** The notice the page was sent back with, if it's this slot's and one it declares; else nothing. */
  read(query: Query): Notice<W> | undefined;
}

/**
 * Declares a slot's notices, words included, beside the page or form that shows them, so a code can't be sent that
 * has no words. A slot is lower-case words joined by hyphens: the URL's `.` comes after it.
 */
export function notices<const S extends string, const W extends Words>(slot: S, words: W & Sendable<W>): Notices<S, W> {
  if (!/^[a-z]+(-[a-z]+)*$/.test(slot)) {
    throw new Error(`A notice slot is lower-case words joined by hyphens, not "${slot}"`);
  }
  /** The codes this slot has words for, of one kind. */
  const declared = (kind: Kind): string[] => Object.keys(words[kind] ?? {});
  return {
    slot,
    words,
    at: (to) => ({
      // One implementation for both overloads: a string `codes` is the fallback, so that rule is a `Fallback`.
      on: ((status: number, codes?: string | readonly string[]): Refusal =>
        typeof codes === "string" || codes === undefined
          ? { status, to, slot, types: declared("refused"), fallback: codes }
          : { status, to, slot, types: codes }) as Landing<W>["on"],
      done: (code) => ({ to, slot, code }),
    }),
    read(query) {
      const value = query[NOTICE];
      if (typeof value !== "string" || !value.startsWith(`${slot}.`)) return undefined;
      const code = value.slice(slot.length + 1);
      for (const kind of KINDS) {
        const table: Readonly<Record<string, unknown>> | undefined = words[kind];
        // Own keys only: `in` would also match "toString" and the like.
        if (table && Object.hasOwn(table, code)) return { kind, code, words: table[code] } as Notice<W>;
      }
      return undefined;
    },
  };
}

/** `to`, with the notice: `/manage/leagues/…?notice=teams.on-the-ladder`. */
export const withNotice = (to: string, slot: string, code: string): string =>
  `${to}${to.includes("?") ? "&" : "?"}${NOTICE}=${encodeURIComponent(`${slot}.${code}`)}`;

/** Why a write was refused, as a page says it: what didn't happen, then why. */
export interface RefusedWords {
  title: string;
  description: string;
}

/** A refusal that kept nothing, in the words most of them open with, then why. */
export const didntSave = (description: string): RefusedWords => ({ title: "That didn't save", description });

/** A write refused with no words of its own: the page was out of date. */
export const THINGS_MOVED = "Things moved while you were looking. Have a look and try again.";

/**
 * What any page says of a conflict nothing has words for: a 409 whose type the action declares neither as a refusal nor
 * as already so. Here, rather than beside a page, since no action declares it: the app's layout shows it above whatever
 * page the write lands on (`components/shell/page-notice.tsx`).
 */
export const pageNotices = notices("page", {
  refused: {
    conflict: { title: "That didn't go through", description: THINGS_MOVED },
  },
});

/**
 * What a server action declares about its write: where it lands, and what it tolerates. `D` is what the API answers
 * when it went through, for a landing that depends on it.
 */
export interface Triage<D = unknown> {
  /** What it refreshes when it went through or lost a race (`revalidatePath`): the whole app, unless it says. */
  readonly refresh?: string | readonly [path: string, type: "layout" | "page"];
  /** Statuses, besides a 404, that mean someone got there first: refresh, then land without the notice, or return. */
  readonly lostRace?: readonly number[];
  /** A 409's types (ADR-0017) that mean it's already as they wanted it, or settled: the same as a lost race. */
  readonly alreadySo?: readonly RefusalCode[];
  /** Refusal rules, tried in order; the first that matches lands, without a refresh unless `refreshRefused`. */
  readonly refused?: Refusal | readonly Refusal[];
  /**
   * A refusal refreshes too, before it lands: it means things moved under the page (a game its draw no longer has), so
   * no page keeps showing them as they were. Without it, a refusal refreshes nothing.
   */
  readonly refreshRefused?: boolean;
  /**
   * `writeForm` only: a refusal the form shows itself, in these words by field ("form" for its own), since landing
   * anywhere would lose what was typed. Asked of any reply but a 2xx, or a 400 with the API's own messages; nothing
   * leaves the reply to the rules.
   */
  readonly inForm?: (reply: Reply) => FormState["errors"] | undefined;
  /**
   * Where it lands when it went through. Without it, the action returns. A path alone says nothing there, and clears
   * a notice the page was sent back with before. A function of what the API answered (a name as the API holds it, a
   * new id) lands only a write that went through: after a lost race the action returns, with nothing to go on.
   */
  readonly land?: Land | string | ((data: D) => Land | string);
}

/** A `useActionState` form's state: the API's messages by field (ADR-0010), and "form" for the form's own. */
export interface FormState {
  errors: Record<string, string[]>;
}

/** The API's reply, as the triage reads it. */
export interface Reply {
  readonly status: number;
  /** The ProblemDetails `type` (ADR-0017), when it has one. */
  readonly type?: string;
  /** A validation problem's messages by field, when it has them (`errors` null is none). */
  readonly errors?: Readonly<Record<string, string[]>>;
  /** A 2xx's body, if it has one. */
  readonly data?: unknown;
}

/** The reply from what any openapi-fetch method answers: `{ data, error, response }`. */
export function replyOf({
  data,
  error,
  response,
}: {
  readonly data?: unknown;
  readonly error?: unknown;
  readonly response: { readonly status: number };
}): Reply {
  const problem: Readonly<Record<string, unknown>> = typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  return {
    status: response.status,
    type: typeof problem.type === "string" ? problem.type : undefined,
    errors: "errors" in problem ? ((problem.errors ?? {}) as Record<string, string[]>) : undefined,
    data,
  };
}

/** What became of a write. */
export type Outcome =
  | { readonly kind: "done"; readonly data?: unknown }
  | { readonly kind: "signed-out" }
  | { readonly kind: "invalid"; readonly errors: Readonly<Record<string, string[]>> }
  | { readonly kind: "refused"; readonly rule: Refusal; readonly code: string }
  | { readonly kind: "lost-race" }
  | { readonly kind: "failed"; readonly status: number };

/**
 * The triage, in a fixed order (ADR-0042), and how `stepsOf` lands each outcome:
 *
 * 1. A 2xx went through: refresh, then land where the action says, or return.
 * 2. A 401: the session has gone, whatever the action declares. It goes to sign in, as a page load does.
 * 3. A `useActionState` form only: a 400 carrying `errors` is the form's to show, or a refusal the action gives its
 *    own words for (`inForm`). The form's state, with nothing refreshed.
 * 4. A 409 the action declares already so (`alreadySo`): as a lost race.
 * 5. The action's refusal rules, in order: the first that matches lands with its notice, without a refresh unless the
 *    action says (`refreshRefused`).
 * 6. A 404, or a status the action tolerates, as a lost race: what it was about has gone, or someone got there first.
 *    Refresh, then land without the notice, or return.
 * 7. Any other 409: the page the write lands on says it didn't go through (`pageNotices`). A quiet write, which lands
 *    nowhere, is a lost race. Where only the API's answer would say which page (`land` a function), it failed.
 * 8. Anything else failed: an error that names the call, for the error page.
 */
export function outcomeOf<D>(reply: Reply, triage: Triage<D>, form: boolean): Outcome {
  if (reply.status >= 200 && reply.status < 300) return { kind: "done", data: reply.data };
  if (reply.status === 401) return { kind: "signed-out" };
  if (form) {
    const errors = reply.status === 400 && reply.errors ? reply.errors : triage.inForm?.(reply);
    if (errors) return { kind: "invalid", errors };
  }
  if (reply.status === 409 && reply.type !== undefined && triage.alreadySo?.some((code) => code === reply.type))
    return { kind: "lost-race" };
  for (const rule of [triage.refused ?? []].flat()) {
    if (rule.status !== reply.status) continue;
    const code = reply.type !== undefined && rule.types.includes(reply.type) ? reply.type : rule.fallback;
    if (code !== undefined) return { kind: "refused", rule, code };
  }
  if (reply.status === 404 || triage.lostRace?.includes(reply.status)) return { kind: "lost-race" };
  if (reply.status === 409) {
    // Quiet, with refusals of its own or not: going through later lands nowhere, so it wouldn't take the notice away.
    if (triage.land === undefined) return { kind: "lost-race" };
    const page = pageOf(triage.land);
    if (page !== undefined) return { kind: "refused", rule: pageNotices.at(page).on(409, "conflict"), code: "conflict" };
  }
  return { kind: "failed", status: reply.status };
}

/** The page a write lands on, if it lands on one whatever the API answers. */
function pageOf<D>(land: Triage<D>["land"]): string | undefined {
  if (typeof land === "function") return undefined;
  return typeof land === "string" ? land : land?.to;
}

/** One thing the runner does, in order. A redirect ends the action: nothing after it runs. */
export type Step =
  | { readonly refresh: readonly [path: string, type?: "layout" | "page"] }
  | { readonly redirect: string }
  /** A redirect too, to sign in: the runner knows where, from the request. */
  | { readonly signIn: true }
  | { readonly state: FormState }
  | { readonly fail: string };

/**
 * How an outcome lands. `call` names the API call for the error a failure throws: `DELETE /leagues/…/teams/…`.
 * A refusal redirects without a refresh: nothing changed, unless the action says it means things did (`refreshRefused`).
 */
export function stepsOf<D>(outcome: Outcome, triage: Triage<D>, call: string): Step[] {
  const refresh: Step = { refresh: typeof triage.refresh === "string" ? [triage.refresh] : (triage.refresh ?? ["/", "layout"]) };
  const { land } = triage;
  switch (outcome.kind) {
    case "done": {
      // The body as the call's own types have it: `write` takes `D` from `send`.
      const to = typeof land === "function" ? land(outcome.data as D) : land;
      if (to === undefined) return [refresh];
      return [refresh, { redirect: typeof to === "string" ? to : withNotice(to.to, to.slot, to.code) }];
    }
    case "signed-out":
      return [{ signIn: true }];
    case "invalid":
      return [{ state: { errors: { ...outcome.errors } } }];
    case "refused":
      return [...(triage.refreshRefused ? [refresh] : []), { redirect: withNotice(outcome.rule.to, outcome.rule.slot, outcome.code) }];
    case "lost-race": {
      const to = pageOf(land);
      return to === undefined ? [refresh] : [refresh, { redirect: to }];
    }
    case "failed":
      return [{ fail: `${call} failed with ${outcome.status}` }];
  }
}

/** A call as the error names it: the method, and the path with its ids in place (`PUT /clubs/…/join-link`). */
export function callOf(method: string, path: string, params?: Readonly<Record<string, unknown>>): string {
  const filled = path.replace(/\{([^}]+)\}/g, (whole, name: string) =>
    params && Object.hasOwn(params, name) ? String(params[name]) : whole,
  );
  return `${method} ${filled}`;
}
