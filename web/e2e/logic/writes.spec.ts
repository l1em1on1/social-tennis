import { expect, test } from "@playwright/test";
import { outcomeOf } from "../../src/lib/writes/core";
import { describeFieldError } from "../../src/words/field-errors";

const errors = { note: ["The API's message."] };

test("a form words each field's codes, and leaves the API's messages out", () => {
  const reply = { status: 400, errors, codes: { note: [{ code: "note-too-long" as const, limit: 200 }] } };

  expect(outcomeOf(reply, {}, true)).toEqual({ kind: "invalid", errors: { note: ["Keep the note to 200 characters."] } });
});

test("a reply without codes, from an API before them, says only that something wasn't taken", () => {
  expect(outcomeOf({ status: 400, errors }, {}, true)).toEqual({
    kind: "invalid",
    errors: { form: ["Some of the values weren't ones this form offers. Reload and try again."] },
  });
});

test("a problem with more than one value reads with each in its place", () => {
  expect(describeFieldError({ code: "stage-length-out-of-range", min: 1, limit: 12 })).toBe("A Stage lasts from 1 to 12 weeks or months.");
  expect(describeFieldError({ code: "later-week-shorter-than-round", date: "2026-07-30", changesFrom: "2026-07-02" })).toBe(
    "The week of 30 Jul 2026 is shorter than a round. It can change from 2 Jul 2026, four weeks before: until then, pick a shorter round.",
  );
  expect(describeFieldError({ code: "division-left-with-one", division: 2 })).toBe(
    "Division 2 would be left with one Team: name a replacement for a Team that has withdrawn.",
  );
});
