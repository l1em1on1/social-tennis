import type { Preview } from "@storybook/nextjs-vite";
import { Big_Shoulders, Figtree, Geist_Mono } from "next/font/google";
import { sb } from "storybook/test";
import "../src/app/globals.css";
import { allModes } from "./modes";

// Stories run the real server actions (ADR-0042). Only the seam that attaches the
// session and calls the API is replaced, by src/lib/api/__mocks__/server.ts (Storybook docs,
// "Mock files"), which answers as each story scripts it (__mocks__/scripted.ts).
sb.mock("../src/lib/api/server.ts");

// As in the root layout, which stories don't render: the font variables
// globals.css reads, on an element that also sets the page's font and colours.
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const bigShoulders = Big_Shoulders({ variable: "--font-big-shoulders", subsets: ["latin"], axes: ["opsz"] });

const preview: Preview = {
  parameters: {
    // Every page is in the app router, so next/link, next/form and usePathname get its mocks.
    nextjs: { appDirectory: true },
    layout: "fullscreen",
    // Snapshots are a paid allowance, so a story goes to Chromatic only if it asks to, with
    // `chromatic: { disableSnapshot: false }`: one for each look, not one for each wording (ADR-0009). Turning one off
    // or renaming it drops its baseline.
    chromatic: { disableSnapshot: true, modes: { light: allModes.light } },
  },
  decorators: [
    (Story) => (
      <div className={`${figtree.variable} ${geistMono.variable} ${bigShoulders.variable} bg-bg p-4 font-sans text-fg antialiased`}>
        <Story />
      </div>
    ),
  ],
};

export default preview;
