import type { MetadataRoute } from "next";

/**
 * Lets a phone add the app to its Home Screen, where it opens without the browser's bars (#628). The proxy lets it and
 * its icons through signed out: a browser asks for them without cookies.
 *
 * The icons are icon.svg's ball on a full square, since phones round the corners themselves. The `maskable` one keeps
 * the ball within the middle 80%, and runs the line across, for Android to cut to its own shape. iPhones use apple-icon.png.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Hits & Giggles",
    short_name: "Hits & Giggles",
    description: "Club league scores, ladders, and fixtures.",
    lang: "en-GB",
    start_url: "/",
    display: "standalone",
    // --st-bg and --st-court in globals.css: the page's and the header's, in light.
    background_color: "#e6f0fa",
    theme_color: "#0b57a8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
