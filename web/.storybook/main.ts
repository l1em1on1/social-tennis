import type { StorybookConfig } from "@storybook/nextjs-vite";

/**
 * Stories for the visual components (ADR-0015): each one
 * at the 360px phone width (modes.ts), published to Chromatic's
 * Storybook project. Runs in the `storybook` compose service (ADR-0005).
 */
const config: StorybookConfig = {
  framework: "@storybook/nextjs-vite",
  stories: ["../src/**/*.stories.tsx"],
  staticDirs: ["../public"],
  core: { disableTelemetry: true },
};

export default config;
