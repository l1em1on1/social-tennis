"use client";

import { useState, type ReactNode } from "react";
import { IconButton } from "@/components/ui/icon-button";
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
    <IconButton
      icon={copied ? "check" : "share"}
      label={copied ? words.copied : words.title}
      tone="accent"
      className="bg-surface shadow-card"
      onClick={share}
      onBlur={() => setCopied(false)}
      aria-live="polite"
    />
  );
}
