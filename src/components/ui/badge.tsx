import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * The app's single pill/badge primitive (Task 13) — everything that used to
 * hand-roll `inline-flex items-center rounded-full px-2.5 py-1 text-xs
 * font-semibold ...` across Tasks 6-11 now goes through here.
 *
 * ## Why the tone palette looks the way it does
 *
 * The prototype coloured badges as "tint background + same-hue darker
 * text" (`.badge.st-Won { background: var(--green-tint); color: var(--green) }`).
 * Measured against WCAG 2.1 AA, most of those pairings fail at the 11.5px
 * the prototype used and at the 12px this app uses — badge text is "normal"
 * text (AA large-text only starts at 18.66px bold), so it needs 4.5:1:
 *
 *   --green  on --green-tint   3.70:1  FAIL
 *   --coral  on --coral-tint   3.19:1  FAIL
 *   --amber  on --amber-tint   1.90:1  FAIL
 *   --signal-dark on --signal-tint 5.87:1  pass
 *
 * Rather than invent per-status darker hexes (exactly what the brief says
 * not to copy from the prototype), the semantic hue moves to the parts of
 * the badge that don't carry text — the border and the leading dot — while
 * the label itself uses `--ink`, which clears 12:1 on every tint. The
 * result stays recognisably the prototype's badge, reads at a glance by
 * colour, and is legible for everyone.
 *
 * `amber-strong` is the one solid-fill tone (`--amber` background, `--ink`
 * label, 7.48:1) — used for Negotiation so the hottest live pipeline stage
 * is distinguishable from Interested without introducing a sixth hue.
 */
export type BadgeTone = "neutral" | "signal" | "amber" | "amber-strong" | "green" | "coral" | "ink";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-line bg-paper text-ink",
  signal: "border-signal/45 bg-signal-tint text-ink",
  amber: "border-amber/50 bg-amber-tint text-ink",
  "amber-strong": "border-amber bg-amber text-ink",
  green: "border-green/45 bg-green-tint text-ink",
  coral: "border-coral/45 bg-coral-tint text-ink",
  ink: "border-ink bg-ink text-white",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-muted",
  signal: "bg-signal",
  amber: "bg-amber",
  "amber-strong": "bg-ink",
  green: "bg-green",
  coral: "bg-coral",
  ink: "bg-white",
};

export interface BadgeProps {
  tone?: BadgeTone;
  /** Leading colour dot — the part that carries the semantic hue. */
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = "neutral", dot = false, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot ? <span className={cn("size-1.5 shrink-0 rounded-full", DOT_CLASSES[tone])} /> : null}
      {children}
    </span>
  );
}

/**
 * Solid tone swatch for legends and bar-chart fills — i.e. tone used
 * *without* a badge around it.
 *
 * Not simply `DOT_CLASSES`: inside a solid `amber-strong` badge the dot has
 * to be `--ink` to be visible against the amber fill, but a standalone bar
 * painted `--ink` reads as "black", not "the hotter amber". So the two
 * amber tones separate here by weight instead — `amber-strong` gets the
 * full `--amber`, `amber` a lightened one — which is what the Dashboard's
 * status-breakdown bars need to tell Interested from Negotiation.
 */
export const TONE_FILL_CLASSES: Record<BadgeTone, string> = {
  ...DOT_CLASSES,
  amber: "bg-amber/55",
  "amber-strong": "bg-amber",
  ink: "bg-ink",
};
