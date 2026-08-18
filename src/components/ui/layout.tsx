import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * Page-level layout primitives (Task 13) — ports of the prototype's
 * `.main` / `.page-head` / `.panel` / `.empty` rules
 * (`reference/inspire-broadband-crm.html`, ~lines 105-160).
 *
 * Every page under `(protected)` had grown its own copy of
 * `<div className="flex flex-col gap-6 p-6">` + a hand-written
 * `<h1 className="text-xl ...">` + `<p className="text-sm text-muted">`.
 * Routing all of them through `PageShell`/`PageHeader` is what makes page
 * padding, heading size and description colour actually identical rather
 * than coincidentally similar.
 */

export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-5 px-7 py-6 pb-14", className)}>{children}</div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Right-aligned controls (filters, "+ new" buttons). */
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded border border-line bg-card p-5", className)}>
      {title || actions ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h3 className="text-base font-semibold text-ink">{title}</h3> : null}
            {description ? <p className="mt-1 text-xs text-muted">{description}</p> : null}
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function EmptyState({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("px-5 py-12 text-center text-sm text-muted", className)}>{children}</p>
  );
}

/**
 * Inline status message. `tone` maps onto the same semantic palette as
 * `Badge`, and — like `Badge` — the label text is `--ink`/`--ink-soft`
 * rather than the tint's own hue, because `--coral` on `--coral-tint`
 * measures 3.19:1 (below AA). Earlier tasks used exactly that failing
 * pairing for every form error; this replaces it.
 */
export function Callout({
  tone = "info",
  role,
  children,
  className,
}: {
  tone?: "info" | "success" | "warning" | "error";
  role?: "alert" | "status";
  children: ReactNode;
  className?: string;
}) {
  const toneClasses = {
    info: "border-signal/45 bg-signal-tint",
    success: "border-green/45 bg-green-tint",
    warning: "border-amber/55 bg-amber-tint",
    error: "border-coral/55 bg-coral-tint",
  }[tone];

  return (
    <div
      role={role}
      className={cn("rounded border px-4 py-3 text-sm text-ink", toneClasses, className)}
    >
      {children}
    </div>
  );
}
