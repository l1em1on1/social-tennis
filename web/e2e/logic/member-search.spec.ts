import { expect, test } from "@playwright/test";
import { membersHref, membersView } from "@/lib/club";

test("paging through members keeps No level, name and Plays as together", () => {
  const view = membersView({ q: "Lee", level: "none", gender: "Female" });
  expect(membersHref("club", { ...view, offset: 50 })).toBe("/manage/clubs/club/members?q=Lee&level=none&gender=Female&offset=50");
  expect(membersHref("club", membersView({ level: "" }))).toBe("/manage/clubs/club/members");
});
