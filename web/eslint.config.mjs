import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const SAME_IN_EVERY_ENVIRONMENT = [
  {
    selector: "ImportExpression[source.value=/(^|\\/)(msw|openapi-msw|mock-api|mocks)(\\/|$)/]",
    message: "Stand-ins are separate services, reached by address (ADR-0009).",
  },
  {
    selector:
      "MemberExpression[object.object.name='process'][object.property.name='env']:matches([property.name=/^(NODE_ENV|MOCK_API)$/], [property.value=/^(NODE_ENV|MOCK_API)$/])",
    message: "The app is the same in every environment (ADR-0009): configure what differs by its own setting.",
  },
  {
    selector: "VariableDeclarator[init.object.name='process'][init.property.name='env'] Property[key.name=/^(NODE_ENV|MOCK_API)$/]",
    message: "The app is the same in every environment (ADR-0009): configure what differs by its own setting.",
  },
];

const WORDS_ELSEWHERE = 'What members read lives in src/words/ (docs/agents/clean-code.md, "The web").';

// SVG path data (d) often starts with a capital M followed by coordinates.
// A sentence starts with a capital and has a space: class names, codes and paths don't. An error's message is for the log.
const NO_WORDS_IN_CODE = [
  { selector: "JSXText[value=/\\p{L}/u]", message: WORDS_ELSEWHERE },
  { selector: "JSXAttribute[name.name!='value'][name.name!='d'] > Literal[value=/^\\p{Lu}/u]", message: WORDS_ELSEWHERE },
  { selector: ":not(NewExpression):not(JSXAttribute[name.name='d']) > Literal[value=/^\\p{Lu}\\S* \\S/u]", message: WORDS_ELSEWHERE },
  { selector: ":not(NewExpression) > TemplateLiteral > TemplateElement[value.cooked=/^\\p{Lu}\\S* /u]", message: WORDS_ELSEWHERE },
  // After a value: "${name}'s clubs", "${name} is in".
  {
    selector: ":not(NewExpression) > TemplateLiteral > TemplateElement[value.cooked=/^(['’]| (?!.*[-:[])).*\\p{L}{2}/u]",
    message: WORDS_ELSEWHERE,
  },
];

/** Every area whose words have moved to src/words/. */
const WORDS_MOVED = [
  "src/components/club-name-form.tsx",
  "src/components/past-results.tsx",
  "src/app/(app)/admin/clubs/[[]clubId[]]/past-results/page.tsx",
  "src/app/(app)/admin/user-row.tsx",
  "src/app/(app)/admin/{page,notices}.tsx",
  "src/app/(app)/admin/clubs-card.tsx",
  "src/components/stage-close-sections.tsx",
  "src/components/stage-close-form.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/close/page.tsx",
  "src/components/use-starting-ladder.ts",
  "src/components/league-start-form.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/start/page.tsx",
  "src/components/league-setup-sections.tsx",
  "src/components/league-setup-form.tsx",
  "src/app/(app)/page.tsx",
  "src/app/(app)/join/[[]code[]]/page.tsx",
  "src/components/ui/retry-button.tsx",
  "src/app/not-found.tsx",
  "src/app/error.tsx",
  "src/app/(app)/error.tsx",
  "src/app/login/sign-in-form.tsx",
  "src/app/login/page.tsx",
  "src/app/auth/verify/page.tsx",
  "src/app/(app)/manage/clubs/[[]clubId[]]/ended-leagues/**",
  "src/app/(app)/manage/{leagues,socials}/new/page.tsx",
  "src/components/{club-leagues,club-socials,club-players-gone}.tsx",
  "src/components/{club-courts,court-list,court-row,member-sheets}.tsx",
  "src/app/(app)/manage/page.tsx",
  "src/app/(app)/manage/clubs/[[]clubId[]]/{page,notices}.tsx",
  "src/components/{join-link-switch,reset-join-link,club-rating-switch}.tsx",
  "src/app/(app)/clubs/[[]clubId[]]/stats/**",
  "src/components/stats-period.tsx",
  "src/app/(app)/manage/clubs/[[]clubId[]]/members/{page,notices}.tsx",
  "src/components/{level-form,level-sheet}.tsx",
  "src/app/(app)/coaching/**",
  "src/app/(app)/manage/clubs/[[]clubId[]]/coaching/**",
  "src/app/(app)/manage/clubs/[[]clubId[]]/ratings/**",
  "src/app/(app)/games/**",
  "src/app/(app)/notifications/**",
  "src/app/(app)/profiles/**",
  "src/app/(app)/socials/[[]socialId[]]/stats/**",
  "src/app/(app)/socials/page.tsx",
  "src/app/(app)/socials/[[]socialId[]]/page.tsx",
  "src/app/(app)/socials/[[]socialId[]]/past-weeks/**",
  "src/components/social-card.tsx",
  "src/components/social-weeks.tsx",
  "src/components/socials-at-club.tsx",
  "src/components/social-rating-card.tsx",
  "src/components/social-settings-card.tsx",
  "src/components/club-coaching.tsx",
  "src/components/coach*.tsx",
  "src/components/default-times-form.tsx",
  "src/components/delete-competition.tsx",
  "src/components/division-games.tsx",
  "src/components/game-*.tsx",
  "src/components/guest-results.tsx",
  "src/app/(app)/manage/clubs/*/members/*/guest-results/page.tsx",
  "src/components/log-out-form.tsx",
  "src/components/manage-coaching-notice.tsx",
  "src/components/managed-coaching*.tsx",
  "src/components/notification-*.tsx",
  "src/components/other-replies.tsx",
  "src/components/follow-players.tsx",
  "src/app/(app)/leagues/**",
  "src/components/availability-*.tsx",
  "src/components/held-up-banner.tsx",
  "src/components/league-card.tsx",
  "src/components/league-partner-request.tsx",
  "src/components/league-setup-lines.tsx",
  "src/components/league-to-join-card.tsx",
  "src/components/league-withdrawal.tsx",
  "src/components/standings-table.tsx",
  "src/components/tie-mark-form.tsx",
  "src/components/player-stats-table.tsx",
  "src/components/stats-summary.tsx",
  "src/components/player-form.tsx",
  "src/app/(app)/socials/[[]socialId[]]/weeks/**",
  "src/components/social-board.tsx",
  "src/components/social-draw-card.tsx",
  "src/components/social-draw-name.tsx",
  "src/components/social-draw-round.tsx",
  "src/components/social-draw.tsx",
  "src/components/social-list.tsx",
  "src/components/social-night-row.tsx",
  "src/components/social-night.tsx",
  "src/components/social-replies.tsx",
  "src/components/social-week-card.tsx",
  "src/components/player-league-games.tsx",
  "src/components/profile-*.tsx",
  "src/components/push-*.tsx",
  "src/components/result-status-badge.tsx",
  "src/components/score-*.tsx",
  "src/components/shell/bottom-nav.tsx",
  "src/components/shell/player-switcher.tsx",
  "src/components/shell/footer-links.tsx",
  "src/components/shell/notification-bell.tsx",
  "src/components/social-week-stats.tsx",
  "src/components/social-week-share.tsx",
  "src/components/substitutes-card.tsx",
  "src/components/use-push-device.ts",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/roster.tsx",
  "src/components/partner-swap-sections.tsx",
  "src/components/partner-swap-form.tsx",
  "src/components/partner-sheet.tsx",
  "src/components/partner-messages.tsx",
  "src/components/withdrawal-requests.tsx",
  "src/components/team-pairing-form.tsx",
  "src/components/managers-card.tsx",
  "src/components/games-to-settle.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/teams.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/stage.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/page.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/managers.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/notices.tsx",
  "src/app/(app)/manage/leagues/[[]leagueId[]]/entry.tsx",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The app is the same code in every environment (ADR-0009): it neither asks
  // which one it is in nor carries a stand-in for anything.
  {
    files: ["src/**/*.{ts,tsx}", "next.config.ts"],
    ignores: ["**/*.stories.tsx", "**/__mocks__/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^|/)(msw|openapi-msw|mock-api|mocks)(/|$)",
              message: "Stand-ins are separate services, reached by address (ADR-0009).",
            },
          ],
        },
      ],
      "no-restricted-syntax": ["error", ...SAME_IN_EVERY_ENVIRONMENT],
    },
  },
  {
    files: WORDS_MOVED,
    ignores: ["**/*.stories.tsx"],
    rules: { "no-restricted-syntax": ["error", ...SAME_IN_EVERY_ENVIRONMENT, ...NO_WORDS_IN_CODE] },
  },
  // A callback that a function returns doesn't get its type from where it's
  // passed, so the default that skips a function returning one is off
  // (docs/agents/clean-code.md, "The web").
  {
    files: ["**/*.{ts,tsx,mts}"],
    rules: {
      "@typescript-eslint/explicit-function-return-type": ["error", { allowExpressions: true, allowHigherOrderFunctions: false }],
    },
  },
  // Layout is Prettier's: last, so it turns off any rule that would disagree with it.
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Playwright output (generated, not source):
    "playwright-report/**",
    "test-results/**",
    // Storybook build output:
    "storybook-static/**",
  ]),
]);

export default eslintConfig;
