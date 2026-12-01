// The web code's one formatter (ADR-0037): `npm run format` fixes, `npm run format:check` checks (CI's lint job).
/** @type {import("prettier").Config & import("prettier-plugin-tailwindcss").PluginOptions} */
const config = {
  // The width that changed the fewest lines of the code as it stood (ADR-0037).
  printWidth: 140,
  // Tailwind classes in one order, the one Tailwind's own docs use, from the app's v4 theme.
  plugins: ["prettier-plugin-tailwindcss"],
  tailwindStylesheet: "./src/app/globals.css",
  // `cx(...)` (src/lib/cx.ts) joins class lists, so its strings are sorted too.
  tailwindFunctions: ["cx"],
};

export default config;
