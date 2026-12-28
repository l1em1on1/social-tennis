import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { socialStatsWords as words } from "@/words/social-week-stats";

export function StatsPeriod({ path, recent }: { path: string; recent: boolean }): ReactNode {
  return (
    <div className="flex flex-wrap gap-2">
      <ButtonLink href={path} variant={recent ? "secondary" : "primary"} aria-current={!recent ? "page" : undefined}>
        {words.all}
      </ButtonLink>
      <ButtonLink href={`${path}?period=recent`} variant={recent ? "primary" : "secondary"} aria-current={recent ? "page" : undefined}>
        {words.recent}
      </ButtonLink>
    </div>
  );
}
