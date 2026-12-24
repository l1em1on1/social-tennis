/**
 * Chromatic modes: the 360px phone width the app is designed for, and no desktop width for now, to save snapshots. In
 * light only: a dark mode would double them, and the stories' axe run still checks every one in dark (ADR-0009).
 * `colorScheme` sets prefers-color-scheme (Chromatic docs, "Browser options").
 */
export const allModes = {
  light: { viewport: 360, colorScheme: "light" },
} as const;
