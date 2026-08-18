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

/**
 * Badge color classes per status, approximating the prototype's
 * `.badge.st-*` rules (~line 191 of the prototype) using this app's Tailwind
 * theme tokens (`src/app/globals.css`) rather than the prototype's raw
 * hexes. Task 13 does the full visual polish pass — this is "reasonably
 * close, not pixel-perfect".
 */
export const LEAD_STATUS_BADGE_CLASSES: Record<LeadStatus, string> = {
  [LeadStatus.NEW]: "bg-signal-tint text-signal-dark",
  [LeadStatus.CONTACTED]: "bg-amber-tint text-ink-soft",
  [LeadStatus.INTERESTED]: "bg-amber-tint text-ink-soft",
  [LeadStatus.NEGOTIATION]: "bg-amber-tint text-ink-soft",
  [LeadStatus.WON]: "bg-green-tint text-green",
  [LeadStatus.LOST]: "bg-coral-tint text-coral",
};

/**
 * Solid-fill color classes per status, for a status-breakdown bar/dot
 * indicator (Dashboard + Report pages, Task 11) — distinct from
 * `LEAD_STATUS_BADGE_CLASSES` above (which is a tinted pill background for
 * inline badges). Mirrors the prototype's `statusColor` map
 * (`reference/inspire-broadband-crm.html`'s `renderDashboard`/
 * `renderReport`: New→signal, Contacted/Interested/Negotiation→amber,
 * Won→green, Lost→coral) using this app's Tailwind theme tokens.
 */
export const LEAD_STATUS_DOT_CLASSES: Record<LeadStatus, string> = {
  [LeadStatus.NEW]: "bg-signal",
  [LeadStatus.CONTACTED]: "bg-amber",
  [LeadStatus.INTERESTED]: "bg-amber",
  [LeadStatus.NEGOTIATION]: "bg-amber",
  [LeadStatus.WON]: "bg-green",
  [LeadStatus.LOST]: "bg-coral",
};

export const CONNECTION_TYPE_LABELS: Record<ConnectionType, string> = {
  [ConnectionType.HOME]: "Home",
  [ConnectionType.CORPORATE]: "Corporate",
};

/** Home first — matches the prototype's default-selected order. */
export const CONNECTION_TYPE_ORDER: ConnectionType[] = [
  ConnectionType.HOME,
  ConnectionType.CORPORATE,
];
