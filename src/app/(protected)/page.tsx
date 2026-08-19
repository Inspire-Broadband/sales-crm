import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { buildNavModel } from "./_components/nav-model";

/**
 * `/` is not a page of its own — it forwards to the first place the
 * signed-in user is actually allowed to go (Task 13). Until now this route
 * still served the untouched create-next-app template.
 *
 * Dashboard is the intended landing spot, but a role can legitimately be
 * denied `DASHBOARD.view` (Role Management makes every feature/action
 * independently revocable), so this falls through to the first visible nav
 * item and, failing that, to `/forbidden` — reusing `buildNavModel` so the
 * landing choice can never disagree with what the sidebar shows.
 */
export default async function HomePage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  if (hasPermission(ctx, Feature.DASHBOARD, "view")) {
    redirect("/dashboard");
  }

  const nav = buildNavModel(ctx, 0);
  redirect(nav.items[0]?.href ?? nav.adminItems[0]?.href ?? "/forbidden");
}
