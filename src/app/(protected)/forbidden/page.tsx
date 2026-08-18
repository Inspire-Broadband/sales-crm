import Link from "next/link";

/**
 * Landing spot for `requirePermissionOrRedirect` (`@/lib/permissions.ts`)
 * when a logged-in user's role lacks `view` on the feature a page guards.
 * Deliberately lives inside the `(protected)` route group — reaching this
 * page still requires a valid session (the group's `layout.tsx` already
 * enforces that), it's specifically "you're logged in, but not allowed
 * here" rather than "you're not logged in" (that's `/login`).
 *
 * No permission check of its own — every authenticated user, regardless of
 * role, is allowed to see this page (there'd be nowhere to send someone
 * who's blocked from reaching /forbidden itself).
 */
export default function ForbiddenPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold text-ink">Access denied</h1>
      <p className="max-w-sm text-sm text-muted">
        এই পেজ দেখার permission আপনার নেই। প্রয়োজন হলে আপনার Admin-এর সাথে যোগাযোগ করুন।
      </p>
      <Link
        href="/"
        className="mt-2 rounded bg-signal px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark"
      >
        হোমে ফিরে যান
      </Link>
    </div>
  );
}
