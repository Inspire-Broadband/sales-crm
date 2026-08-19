import { Feature } from "@/generated/prisma/enums";
import { hasPermission } from "@/lib/permissions";
import type { UserContext } from "@/lib/scope";

/**
 * The sidebar's contents, derived from the viewing user's permission
 * matrix (Task 13).
 *
 * Kept as a *pure* function over an already-loaded `UserContext` — no I/O —
 * so it is unit-testable and so the layout can call it once per request
 * alongside its other work. It returns plain data (ids, labels, hrefs)
 * rather than JSX, because the sidebar itself is a Client Component
 * (`usePathname` for active-route highlighting) and only serialisable props
 * may cross that boundary; the client half maps `icon` ids onto the icon
 * components.
 *
 * **This is UX, not a security boundary.** Task 10 already gates every page
 * and Server Action server-side, so hiding a nav item changes what a user
 * is *offered*, not what they are *allowed*. It exists because the
 * reference prototype's own sidebar does the same thing (`renderSidebar()`
 * hides the Administration block and the data-tools footer whenever a scope
 * is active), and because showing a Sales Agent six links that all bounce
 * them to /forbidden is a bad experience.
 */
export type NavIconId =
  "dashboard" | "leads" | "followup" | "customers" | "team" | "report" | "search" | "admin";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconId;
  /** Optional badge, e.g. the Follow-ups due-today count. */
  count?: number;
}

export interface NavSubItem {
  id: string;
  label: string;
  href: string;
}

export interface DataToolsAccess {
  /** `GET /api/export/excel` — Feature.EXPORT_IMPORT `read`. */
  excelExport: boolean;
  /** `GET /api/backup` — Feature.ADMIN_USERS `read`. */
  jsonBackup: boolean;
  /** `POST /api/backup/restore` — Feature.ADMIN_USERS `write`. */
  jsonRestore: boolean;
}

export interface NavModel {
  items: NavItem[];
  /** Administration sub-items; the section is hidden entirely when empty. */
  adminItems: NavSubItem[];
  tools: DataToolsAccess;
}

export function buildNavModel(ctx: UserContext, followUpsDueToday: number): NavModel {
  const can = (feature: Feature, action: "view" | "read" | "write") =>
    hasPermission(ctx, feature, action);

  const candidates: Array<NavItem & { feature: Feature }> = [
    {
      id: "dashboard",
      label: "Dashboard",
      href: "/dashboard",
      icon: "dashboard",
      feature: Feature.DASHBOARD,
    },
    { id: "leads", label: "Leads", href: "/leads", icon: "leads", feature: Feature.LEADS },
    {
      id: "followups",
      label: "Follow-ups",
      href: "/followups",
      icon: "followup",
      feature: Feature.FOLLOWUP,
      count: followUpsDueToday,
    },
    {
      id: "customers",
      label: "Customers",
      href: "/customers",
      icon: "customers",
      feature: Feature.CUSTOMERS,
    },
    { id: "team", label: "Sales team", href: "/team", icon: "team", feature: Feature.TEAM },
    { id: "report", label: "Report", href: "/report", icon: "report", feature: Feature.REPORT },
    { id: "search", label: "Search", href: "/search", icon: "search", feature: Feature.SEARCH },
  ];

  const items: NavItem[] = candidates
    .filter((candidate) => can(candidate.feature, "view"))
    .map((candidate) => ({
      id: candidate.id,
      label: candidate.label,
      href: candidate.href,
      icon: candidate.icon,
      count: candidate.count,
    }));

  // Areas rides on Feature.ADMIN_USERS deliberately — see the doc comment
  // on src/app/(protected)/admin/areas/actions.ts for why that reference
  // list doesn't get a Feature of its own.
  const adminCandidates: Array<NavSubItem & { feature: Feature }> = [
    { id: "admin-users", label: "Admin Users", href: "/admin/users", feature: Feature.ADMIN_USERS },
    {
      id: "role-management",
      label: "Role Management",
      href: "/admin/roles",
      feature: Feature.ROLE_MANAGEMENT,
    },
    { id: "areas", label: "Areas", href: "/admin/areas", feature: Feature.ADMIN_USERS },
  ];

  const adminItems: NavSubItem[] = adminCandidates
    .filter((candidate) => can(candidate.feature, "view"))
    .map((candidate) => ({ id: candidate.id, label: candidate.label, href: candidate.href }));

  return {
    items,
    adminItems,
    tools: {
      excelExport: can(Feature.EXPORT_IMPORT, "read"),
      jsonBackup: can(Feature.ADMIN_USERS, "read"),
      jsonRestore: can(Feature.ADMIN_USERS, "write"),
    },
  };
}
