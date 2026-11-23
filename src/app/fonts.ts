import { Schibsted_Grotesk } from "next/font/google";

/**
 * One family for everything: regular for text, heavy and tight for headlines. It is downloaded
 * at build time and served from this origin; nothing is requested from Google at runtime.
 * `latin-ext` carries the Lithuanian letters ą č ę ė į š ų ū ž.
 */
export const sans = Schibsted_Grotesk({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-schibsted",
});
