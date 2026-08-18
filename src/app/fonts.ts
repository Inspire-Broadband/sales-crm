import localFont from "next/font/local";

/**
 * Self-hosted webfonts (Task 13).
 *
 * The prototype (`reference/inspire-broadband-crm.html`) pulled Space
 * Grotesk / Inter / Noto Sans Bengali from the Google Fonts CDN with a
 * `<link>` tag. This app is deployed on-prem for an ISP and must render
 * correctly with no outbound internet access, so the `.woff2` files are
 * vendored into `src/fonts/` and loaded with `next/font/local` — zero
 * runtime requests to `fonts.googleapis.com`/`fonts.gstatic.com`.
 *
 * Subsetting: each file is the Google-served *variable* woff2 for the
 * subset this app actually needs — `latin` for the two UI faces (the whole
 * English UI plus the punctuation/currency glyphs in U+2000-206F), and
 * `bengali` for Noto. Because Noto Sans Bengali is only ever listed *after*
 * Inter/Space Grotesk in the family stacks below, Latin characters resolve
 * from Inter and Bengali characters fall through to Noto, which is exactly
 * the prototype's `'Inter','Noto Sans Bengali',sans-serif` behaviour.
 *
 * `display: "swap"` matches the prototype's `&display=swap`, and
 * `adjustFontFallback` is left at its default so Next.js emits a
 * size-adjusted local fallback face and avoids layout shift while the
 * webfont loads.
 */

/** Body/UI text — the prototype's `'Inter'`. */
export const inter = localFont({
  src: "../fonts/Inter-Variable-latin.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
});

/** Headings, KPI numerals and the brand lockup — the prototype's `'Space Grotesk'`. */
export const spaceGrotesk = localFont({
  src: "../fonts/SpaceGrotesk-Variable-latin.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-space-grotesk",
});

/**
 * Bengali copy. Most user-facing strings in this app are Bengali (see the
 * bilingual convention in the plan), so this is not an optional extra —
 * it's the face that actually renders the majority of the page text.
 */
export const notoSansBengali = localFont({
  src: "../fonts/NotoSansBengali-Variable-bengali.woff2",
  weight: "400 700",
  style: "normal",
  display: "swap",
  variable: "--font-noto-bengali",
  // The vendored file carries only the Bengali subset; without an explicit
  // fallback declaration Next would otherwise measure it against a Latin
  // system font for the size-adjust calculation.
  adjustFontFallback: false,
});

/** Every font variable, for the `<html>` element's className. */
export const fontVariables = [inter.variable, spaceGrotesk.variable, notoSansBengali.variable].join(
  " ",
);
