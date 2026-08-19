import { ButtonLink } from "@/components/ui/button";
import { WarningIcon } from "@/components/ui/icons";
import { PageShell } from "@/components/ui/layout";

/**
 * Landing spot for `requirePermissionOrRedirect` (`@/lib/permissions.ts`)
 * when a logged-in user's role lacks `view` on the feature a page guards.
 * Deliberately lives inside the `(protected)` route group — reaching this
 * page still requires a valid session (the group's `layout.tsx` already
 * enforces that), it's specifically "you're logged in, but not allowed
 * here" rather than "you're not logged in" (that's `/login`). Since Task
 * 13 that layout also supplies the sidebar, so this page is now a real
 * dead end *inside* the app rather than a bare white screen — the user can
 * navigate somewhere they are allowed.
 *
 * No permission check of its own — every authenticated user, regardless of
 * role, is allowed to see this page (there'd be nowhere to send someone
 * who's blocked from reaching /forbidden itself).
 */
export default function ForbiddenPage() {
  return (
    <PageShell className="min-h-[60vh] items-center justify-center text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-coral-tint text-coral [&_svg]:size-6">
        <WarningIcon />
      </span>
      <h1 className="text-xl font-semibold text-ink">Access denied</h1>
      <p className="max-w-sm text-sm text-muted">
        এই পেজ দেখার permission আপনার নেই। প্রয়োজন হলে আপনার Admin-এর সাথে যোগাযোগ করুন।
      </p>
      <ButtonLink href="/" variant="primary">
        হোমে ফিরে যান
      </ButtonLink>
    </PageShell>
  );
}
