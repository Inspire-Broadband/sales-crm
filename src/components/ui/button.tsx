import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "./cn";

/**
 * Button system (Task 13), a direct port of the prototype's `.btn` /
 * `.btn-primary` / `.btn-ghost` / `.btn-sm` rules
 * (`reference/inspire-broadband-crm.html`, ~line 113).
 *
 * `variant="primary"` is the `--signal` teal, exactly as the prototype's
 * `.btn-primary`. `danger` is new — earlier tasks rendered delete controls
 * as bare text links, which gave destructive actions less weight than
 * "Edit"; this gives them a consistent coral treatment instead.
 *
 * No `"use client"`: these render markup only, so they work inside Server
 * Components too. A caller that attaches `onClick` must itself be a Client
 * Component (which is the normal React rule, not a restriction of this
 * file).
 */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "border-signal bg-signal text-white hover:bg-signal-dark hover:border-signal-dark",
  secondary: "border-line bg-card text-ink hover:bg-paper",
  ghost: "border-transparent bg-transparent text-ink-soft hover:bg-paper hover:text-ink",
  danger: "border-coral/40 bg-coral-tint text-ink hover:bg-coral hover:text-white",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "gap-1.5 rounded-lg px-2.5 py-1 text-xs",
  md: "gap-2 rounded-[9px] px-4 py-2 text-sm",
};

const BASE_CLASSES =
  "inline-flex cursor-pointer items-center justify-center border font-semibold transition-colors " +
  "disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0";

export function buttonClasses(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  className?: string,
): string {
  return cn(BASE_CLASSES, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className);
}

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant, size, className, type, ...props }: ButtonProps) {
  return (
    <button
      type={type ?? "button"}
      className={buttonClasses(variant, size, className)}
      {...props}
    />
  );
}

export interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** Same visual treatment as `Button`, for navigation (a real `<a>`, not a click handler). */
export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}

/**
 * Square icon-only button — the prototype's `.icon-btn`. Requires an
 * `aria-label` (an icon alone has no accessible name), which the type
 * signature enforces rather than leaving to reviewer discipline.
 */
export function IconButton({
  className,
  type,
  "aria-label": ariaLabel,
  tone = "neutral",
  ...props
}: ComponentProps<"button"> & { "aria-label": string; tone?: "neutral" | "danger" }) {
  return (
    <button
      type={type ?? "button"}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex size-7 cursor-pointer items-center justify-center rounded-lg border border-transparent transition-colors [&_svg]:size-3.5",
        tone === "danger"
          ? "text-muted hover:bg-coral-tint hover:text-coral"
          : "text-muted hover:bg-paper hover:text-ink",
        className,
      )}
      {...props}
    />
  );
}
