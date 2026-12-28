import type { ReactNode } from "react";
import { ShareLink } from "@/components/social-share-link";
import type { components } from "@/lib/api/schema";
import { publicUrl } from "@/lib/session";
import { weekShareWords as words } from "@/words/social-week-share";

type Week = Pick<components["schemas"]["GetSocialSessionResponse"], "date" | "status" | "draw">;

export function SocialWeekShare({ socialId, week, ended }: { socialId: string; week: Week; ended: boolean }): ReactNode {
  const voting = week.status === "Open" && !ended;
  const draw = week.draw !== null && week.status !== "Cancelled";
  if (!voting && !draw) return null;

  // Share only the member route, without notices or player selections.
  const url = publicUrl(`/socials/${socialId}/weeks/${week.date}`);
  return (
    <details key={url} className="text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent underline">{words.title}</summary>
      <div className="flex flex-col gap-4 rounded-md bg-surface p-4 shadow-card">
        <p className="text-fg-muted">{words.access}</p>
        <div className="grid gap-4 md:grid-cols-2">
          {voting && <ShareLink url={url} target="reply" />}
          {draw && <ShareLink url={url} target="draw" />}
        </div>
      </div>
    </details>
  );
}
