import { expect, test } from "@playwright/test";
import { outcomeOf, type Triage } from "../../src/lib/writes/core";
import { describeFieldError } from "../../src/words/field-errors";

const worded: Triage = { fieldWords: describeFieldError };
const errors = { note: ["The API's message."] };

test("a form words each field's codes, and leaves the API's messages out", () => {
  const reply = { status: 400, errors, codes: { note: [{ code: "note-too-long" as const, limit: 200 }] } };

  expect(outcomeOf(reply, worded, true)).toEqual({ kind: "invalid", errors: { note: ["Keep the note to 200 characters."] } });
});

test("a reply without codes, from an API before them, says only that something wasn't taken", () => {
  expect(outcomeOf({ status: 400, errors }, worded, true)).toEqual({
    kind: "invalid",
    errors: { form: ["Some of the values weren't ones this form offers. Reload and try again."] },
  });
});

test("a form with no words for codes shows the API's messages", () => {
  expect(outcomeOf({ status: 400, errors, codes: {} }, {}, true)).toEqual({ kind: "invalid", errors });
});
