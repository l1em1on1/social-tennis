"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { weekShareWords as words } from "@/words/social-week-share";

export function SocialWeekShare({ url }: { url: string }): ReactNode {
  const [copied, setCopied] = useState(false);

  async function share(): Promise<void> {
    setCopied(false);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ url });
        return;
      } catch (error) {
        // Dismissing the menu must leave the clipboard alone.
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt(words.copy, url);
    }
  }

  return (
    <Button variant="secondary" className="mt-1 self-start" onClick={share} onBlur={() => setCopied(false)} aria-live="polite">
      {copied ? words.copied : words.title}
    </Button>
  );
}
