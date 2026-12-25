import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The app is the same code in every environment (ADR-0009): it neither asks
  // which one it is in nor carries a stand-in for anything. Stories and their
  // mocks aren't in the app.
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
      "no-restricted-syntax": [
        "error",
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
      ],
    },
  },
  // Every named function says what it returns (docs/agents/clean-code.md, "The web"). A callback written in place takes
  // its type from where it's passed (`allowExpressions`), but one that a function returns doesn't, so the default that
  // skips a function returning one is off.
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
