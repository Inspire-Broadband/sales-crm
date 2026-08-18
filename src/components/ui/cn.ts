/**
 * Minimal class-name joiner — the one thing every component in
 * `src/components/ui` needs and the only reason most design systems pull in
 * `clsx`. Falsy entries are dropped so callers can write
 * `cn(base, isActive && activeClasses)`.
 *
 * Deliberately *not* a Tailwind class-merger (`tailwind-merge`): these
 * components put the caller's `className` last, so a caller-supplied
 * utility already wins by CSS source order for the utilities this app uses.
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
