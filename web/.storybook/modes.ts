/**
 * Chromatic modes: the 360px phone width the app is designed for. `wide` is for a story whose layout changes on a
 * computer, and only that story asks for it, to save snapshots. In light only: a dark mode would double them, and the
 * stories' axe run still checks every one in dark (ADR-0009).
 * `colorScheme` sets prefers-color-scheme (Chromatic docs, "Browser options").
 */
export const allModes = {
  light: { viewport: 360, colorScheme: "light" },
  wide: { viewport: 1280, colorScheme: "light" },
} as const;
