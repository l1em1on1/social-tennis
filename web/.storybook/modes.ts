/**
 * Chromatic modes: the 360px phone width the app is designed for, and a desktop width for what changes from the md
 * breakpoint. In light only: a dark mode would double the snapshots, and the stories' axe run still checks every one in
 * dark (ADR-0009). `colorScheme` sets prefers-color-scheme (Chromatic docs, "Browser options").
 */
export const allModes = {
  light: { viewport: 360, colorScheme: "light" },
  /** From the md breakpoint up the shell changes. No story uses it for now, to save snapshots. */
  desktop: { viewport: 1280, colorScheme: "light" },
} as const;
