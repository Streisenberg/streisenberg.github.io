/**
 * Typefaces, served from this site (no request to a font service).
 * Newsreader carries the story; Schibsted Grotesk carries the interface.
 * The Latin Extended subsets (for names such as Müstecaplıoğlu) are declared
 * in globals.css so they load only on pages that use those letters.
 */
import localFont from "next/font/local";

export const serif = localFont({
  src: "./fonts/newsreader-latin-opsz-normal.woff2",
  variable: "--font-serif-base",
  weight: "200 800",
  style: "normal",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
  adjustFontFallback: "Times New Roman",
});

export const serifItalic = localFont({
  src: "./fonts/newsreader-latin-wght-italic.woff2",
  variable: "--font-serif-italic-base",
  weight: "200 800",
  style: "italic",
  display: "swap",
  preload: false,
  fallback: ["Georgia", "Times New Roman", "serif"],
});

export const sans = localFont({
  src: "./fonts/schibsted-grotesk-latin-wght-normal.woff2",
  variable: "--font-sans-base",
  weight: "400 900",
  style: "normal",
  display: "swap",
  fallback: ["system-ui", "Helvetica Neue", "Arial", "sans-serif"],
  adjustFontFallback: "Arial",
});
