import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * KPI card (Task 13) — the prototype's `.kpi` block
 * (`reference/inspire-broadband-crm.html`, ~line 133): 12px muted label,
 * a 24px Space Grotesk numeral, an optional 12px sub-line.
 *
 * `accent` adds the prototype's `.cs-box::before` left rule — a 4px
 * coloured spine used by the Follow-ups call-stat boxes — and tints the
 * value to match, so the "total / pending / done" trio reads at a glance.
 */
export type KpiAccent = "none" | "ink" | "signal" | "amber" | "green" | "coral";

const ACCENT_BAR: Record<KpiAccent, string> = {
  none: "",
  ink: "before:bg-ink-soft",
  signal: "before:bg-signal",
  amber: "before:bg-amber",
  green: "before:bg-green",
  coral: "before:bg-coral",
};

const ACCENT_VALUE: Record<KpiAccent, string> = {
  none: "text-ink",
  ink: "text-ink",
  signal: "text-signal-dark",
  amber: "text-ink",
  green: "text-green",
  coral: "text-coral",
};

export interface KpiCardProps {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  accent?: KpiAccent;
  className?: string;
}

export function KpiCard({ label, value, sub, accent = "none", className }: KpiCardProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded border border-line bg-card px-4 py-4",
        accent !== "none" &&
          `before:absolute before:inset-y-0 before:left-0 before:w-1 before:content-[''] ${ACCENT_BAR[accent]}`,
        className,
      )}
    >
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={cn("mt-2 font-display text-2xl font-bold", ACCENT_VALUE[accent])}>
        {value}
      </div>
      {sub ? <div className="mt-1 text-xs text-muted">{sub}</div> : null}
    </div>
  );
}

/** `repeat(auto-fit, minmax(190px, 1fr))` — the prototype's `.kpi-grid`. */
export function KpiGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("grid gap-3.5", className)}
      style={{ gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}
    >
      {children}
    </div>
  );
}
