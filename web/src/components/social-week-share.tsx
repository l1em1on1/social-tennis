"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ButtonStack } from "@/components/ui/button-stack";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import { drawPicture } from "@/lib/draw-canvas";
import type { PicturedDraw } from "@/lib/draw-picture";
import { weekShareWords as words } from "@/words/social-week-share";

const TRIGGER = "bg-surface shadow-card";

/** False if the device has no menu for it. Dismissing the menu counts as shared: there's nothing more to do. */
async function openShareMenu(data: ShareData): Promise<boolean> {
  if (typeof navigator.share !== "function" || (data.files && !navigator.canShare?.(data))) return false;
  try {
    await navigator.share(data);
    return true;
  } catch (error) {
    return error instanceof Error && error.name === "AbortError";
  }
}

function useSharedLink(url: string): { copied: boolean; share: () => Promise<void>; forget: () => void } {
  const [copied, setCopied] = useState(false);
  async function share(): Promise<void> {
    setCopied(false);
    if (await openShareMenu({ url })) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt(words.copy, url);
    }
  }
  return { copied, share, forget: () => setCopied(false) };
}

function save(file: File): void {
  const href = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = href;
  link.download = file.name;
  link.click();
  // Once the browser has begun saving it.
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

function SharePicture({ draw, date }: { draw: PicturedDraw; date: string }): ReactNode {
  const [making, setMaking] = useState(false);
  const [outcome, setOutcome] = useState("");

  async function share(button: HTMLButtonElement): Promise<void> {
    setMaking(true);
    setOutcome("");
    try {
      const file = new File([await drawPicture(draw, button)], `draw-${date}.png`, { type: "image/png" });
      if (!(await openShareMenu({ files: [file] }))) {
        save(file);
        setOutcome(words.saved);
      }
    } catch {
      setOutcome(words.failed);
    } finally {
      setMaking(false);
    }
  }

  return (
    <>
      <Button fullWidth onClick={(event) => share(event.currentTarget)} disabled={making}>
        {words.picture}
      </Button>
      <p role="status" className="text-sm font-medium empty:hidden">
        {outcome}
      </p>
    </>
  );
}

/** With a draw to picture it asks which to share. Without one there's only the link. */
export function SocialWeekShare({ url, date, draw }: { url: string; date: string; draw: PicturedDraw | null }): ReactNode {
  const { copied, share, forget } = useSharedLink(url);

  if (!draw) {
    return (
      <IconButton
        icon={copied ? "check" : "share"}
        label={copied ? words.copied : words.title}
        tone="accent"
        className={TRIGGER}
        onClick={share}
        onBlur={forget}
        aria-live="polite"
      />
    );
  }
  return (
    <Sheet title={words.title} trigger={words.title} triggerIcon="share" triggerTone="accent" triggerClassName={TRIGGER}>
      <p className="text-sm text-fg-muted">{words.about}</p>
      <ButtonStack>
        <SharePicture draw={draw} date={date} />
        <Button variant="secondary" fullWidth onClick={share} onBlur={forget} aria-live="polite">
          {copied ? words.copied : words.link}
        </Button>
      </ButtonStack>
    </Sheet>
  );
}
