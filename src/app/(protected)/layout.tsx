import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { countScopedFollowUpsDueToday } from "@/lib/followups/queries";
import { hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/scope";
import { AppSidebar } from "./_components/app-sidebar";
import { buildNavModel } from "./_components/nav-model";
import { Topbar } from "./_components/topbar";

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
 *
 * Task 13 turned this from a bare auth gate into the app's actual chrome:
 * the permission-gated sidebar (`buildNavModel` + `AppSidebar`) and the
 * user/logout topbar. `getCurrentUserContext` is wrapped in React `cache()`,
 * so the same call inside each page under this layout re-uses this
 * request's row rather than issuing a second query.
 */
export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: {
      name: true,
      mustChangePassword: true,
      linkedSalesPerson: { select: { name: true } },
    },
  });

  // Session refers to a user that no longer exists (e.g. deleted after the
  // JWT was issued) — treat as unauthenticated.
  if (!user) {
    redirect("/login");
  }

  if (user.mustChangePassword) {
    redirect("/change-password");
  }

  // Only pay for the badge count when the user can actually see the
  // Follow-ups nav item.
  const followUpsDueToday = hasPermission(ctx, Feature.FOLLOWUP, "view")
    ? await countScopedFollowUpsDueToday(ctx)
    : 0;

  const nav = buildNavModel(ctx, followUpsDueToday);

  return (
    <div className="flex min-h-dvh w-full flex-col md:flex-row">
      <div className="md:sticky md:top-0 md:h-dvh">
        <AppSidebar nav={nav} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          name={user.name}
          roleName={ctx.role.name}
          scopeName={user.linkedSalesPerson?.name ?? null}
        />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
