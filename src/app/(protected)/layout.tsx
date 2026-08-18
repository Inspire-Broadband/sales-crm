import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

/**
 * Wraps every route except `/login`, `/change-password`, and the NextAuth
 * API routes (those live outside this route group, see
 * src/app/login/page.tsx and src/app/change-password/page.tsx).
 *
 * `src/proxy.ts` already redirects unauthenticated requests to `/login`
 * before they reach here, but this layout re-checks defensively (it's the
 * layer closest to the data, per Next's recommended pattern) and adds the
 * one check Proxy deliberately doesn't do: a *fresh* database read of
 * `mustChangePassword`. Reading it fresh — instead of caching it in the
 * JWT — means an admin-forced password reset takes effect on the user's
 * very next request, not just at their next login.
 */
export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.userId },
    select: { mustChangePassword: true },
  });

  // Session refers to a user that no longer exists (e.g. deleted after the
  // JWT was issued) — treat as unauthenticated.
  if (!user) {
    redirect("/login");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  return <>{children}</>;
}
