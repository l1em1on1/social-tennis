import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Figtree, Geist_Mono } from "next/font/google";
import { connection } from "next/server";
import { ServiceWorkerKeeper } from "@/components/shell/service-worker-keeper";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/app";
import "./globals.css";

// The text face. Variable fonts, so no weights to list.
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

// The figures face, for every score written out ("6–4 3–6"): its digits are all one width, so scores line up from
// one line to the next.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The display face for the app's name and the page and card titles: tall, like a scoreboard's.
// Its optical size axis gives the display cut at title sizes.
const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  subsets: ["latin"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s · ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  // The name under its icon on an iPhone's Home Screen, rather than the title of the page it was added from.
  appleWebApp: { title: APP_NAME },
};

export const viewport: Viewport = {
  // Matches --st-court in globals.css, the header's blue, so the mobile browser chrome runs into it.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0b57a8" },
    { media: "(prefers-color-scheme: dark)", color: "#0a3a73" },
  ],
};

/** What every page is in: the fonts, and what keeps the service worker registered. */
export default async function RootLayout({ children }: LayoutProps<"/">): Promise<ReactNode> {
  // Every page, including the not-found page, renders per request: Next puts
  // the proxy's CSP nonce on its scripts only while rendering one (Next's CSP
  // guide: "all pages must be dynamically rendered").
  await connection();
  return (
    <html lang="en-GB" className={`${figtree.variable} ${geistMono.variable} ${bigShoulders.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <ServiceWorkerKeeper />
      </body>
    </html>
  );
}
