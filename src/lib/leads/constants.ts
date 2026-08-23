import { ConnectionType, LeadStatus } from "@/generated/prisma/enums";

/**
 * `Lead.source` used to be a fixed `LeadSource` enum (8 members); it's now
 * free text sourced from the admin-editable `LeadSource` reference-list
 * table (`prisma/schema.prisma`, `@/lib/admin/areas/queries`'s
 * `listLeadSourceNames`), the same pattern as `Area`/`BoothLocation`. The
 * stored value IS the display text directly now — there is no separate
 * label map to keep in sync, which is why `LEAD_SOURCE_LABELS`/
 * `LEAD_SOURCE_ORDER` (the old enum-keyed maps) no longer exist here.
 *
 * One piece of the old enum's behavior IS still hard-coded, by explicit
 * product decision: the Lead form's "Sales Booth Location" field appears
 * only when `source` is exactly this literal text — not driven by any flag
 * on the `LeadSource` table, so renaming/removing this exact source in the
 * admin panel silently stops that field from appearing anywhere. Centralized
 * here (not repeated as a raw string in `lead-form.tsx`/`leads/actions.ts`/
 * `validation/lead.ts`) so all four call sites can't drift from each other.
 */
export const SALES_BOOTH_SOURCE_NAME = "Sales Booth";

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  [LeadStatus.NEW]: "New",
  [LeadStatus.CONTACTED]: "Contacted",
  [LeadStatus.INTERESTED]: "Interested",
  [LeadStatus.NEGOTIATION]: "Negotiation",
  [LeadStatus.WON]: "Won",
  [LeadStatus.LOST]: "Lost",
};

/** Six-stage order, matches the prototype's `STATUS` array. */
export const LEAD_STATUS_ORDER: LeadStatus[] = [
  LeadStatus.NEW,
  LeadStatus.CONTACTED,
  LeadStatus.INTERESTED,
  LeadStatus.NEGOTIATION,
  LeadStatus.WON,
  LeadStatus.LOST,
];

/*
 * Status → colour now lives in `src/components/ui/status-badge.tsx`
 * (`LEAD_STATUS_TONES`), consumed by `Badge`. Task 13 removed the
 * `LEAD_STATUS_BADGE_CLASSES` / `LEAD_STATUS_DOT_CLASSES` maps that used to
 * sit here: they had already drifted apart from each other (three statuses
 * shared one badge colour but had three distinct dot colours), which is
 * exactly the failure mode a single semantic mapping prevents.
 */

export const CONNECTION_TYPE_LABELS: Record<ConnectionType, string> = {
  [ConnectionType.HOME]: "Home",
  [ConnectionType.CORPORATE]: "Corporate",
};

/** Home first — matches the prototype's default-selected order. */
export const CONNECTION_TYPE_ORDER: ConnectionType[] = [
  ConnectionType.HOME,
  ConnectionType.CORPORATE,
];
