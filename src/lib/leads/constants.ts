import { ConnectionType, LeadSource, LeadStatus } from "@/generated/prisma/enums";

/**
 * Display labels lifted verbatim from the prototype's `SOURCES`/`STATUS`/
 * `CONN_TYPES` arrays (`reference/inspire-broadband-crm.html`) — these were
 * already English in the prototype, so they stay English here per the
 * "match the prototype's existing choice per string" bilingual rule.
 */
export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  [LeadSource.FACEBOOK]: "Facebook",
  [LeadSource.REFERRAL]: "Referral",
  [LeadSource.WALK_IN]: "Walk-in",
  [LeadSource.PHONE_CALL]: "Phone Call",
  [LeadSource.WEBSITE]: "Website",
  [LeadSource.VISIT]: "Visit",
  [LeadSource.SALES_BOOTH]: "Sales Booth",
  [LeadSource.OTHER]: "Other",
};

export const LEAD_SOURCE_ORDER: LeadSource[] = [
  LeadSource.FACEBOOK,
  LeadSource.REFERRAL,
  LeadSource.WALK_IN,
  LeadSource.PHONE_CALL,
  LeadSource.WEBSITE,
  LeadSource.VISIT,
  LeadSource.SALES_BOOTH,
  LeadSource.OTHER,
];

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
