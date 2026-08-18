import { Feature } from "@/generated/prisma/enums";

/**
 * Display labels for the Role Management grid — matches the prototype's
 * `DEFAULT_FEATURES` list (`reference/inspire-broadband-crm.html`, ~line
 * 471) label-for-label, just keyed by the Prisma `Feature` enum instead of
 * the prototype's string ids (`'export-import'` → `EXPORT_IMPORT`, etc).
 */
export const FEATURE_LABELS: Record<Feature, string> = {
  [Feature.DASHBOARD]: "Dashboard",
  [Feature.LEADS]: "Leads",
  [Feature.FOLLOWUP]: "Follow-ups",
  [Feature.CUSTOMERS]: "Customers",
  [Feature.TEAM]: "Sales team",
  [Feature.REPORT]: "Report",
  [Feature.SEARCH]: "Search",
  [Feature.EXPORT_IMPORT]: "Excel Export/Import",
  [Feature.ADMIN_USERS]: "Admin Users",
  [Feature.ROLE_MANAGEMENT]: "Role Management",
};

/** The 4 permission actions, in the prototype's `PERMS` display order. */
export const PERMISSION_ACTIONS = ["view", "read", "write", "delete"] as const;

export const PERMISSION_ACTION_LABELS: Record<(typeof PERMISSION_ACTIONS)[number], string> = {
  view: "View",
  read: "Read",
  write: "Write",
  delete: "Delete",
};
