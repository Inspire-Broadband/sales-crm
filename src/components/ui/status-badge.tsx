import type { ConnectionStatus, LeadStatus } from "@/generated/prisma/enums";
import { CONNECTION_STATUS_LABELS } from "@/lib/customers/constants";
import { LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import { Badge, type BadgeTone } from "./badge";

/**
 * Semantic status → tone mapping (Task 13). One place decides what colour a
 * `LeadStatus` or `ConnectionStatus` is, so the Leads table, the Follow-ups
 * table, Search results, the Dashboard breakdown bars and the Report all
 * agree — previously each page reached for its own `Record<Status, string>`
 * of Tailwind classes.
 *
 * The ladder for `LeadStatus` follows the pipeline, not the rainbow:
 *
 *   NEW          neutral       nothing has happened yet
 *   CONTACTED    signal        first contact made — the brand's "engaged" teal
 *   INTERESTED   amber         warm, needs working
 *   NEGOTIATION  amber-strong  hottest live stage; solid fill so it reads
 *                              differently from Interested without a 6th hue
 *   WON          green         closed-won
 *   LOST         coral         closed-lost
 *
 * `ConnectionStatus` maps on the same palette: Active → green, Suspended →
 * amber (recoverable), Inactive → coral (disconnected).
 *
 * Deliberately NOT the prototype's one-off hexes (`New:#3B4C8C`,
 * `Interested:#C99A0A`, `Negotiation:#C97A0A`, ...) — those sit outside the
 * Task 1 token palette and several of them fail contrast; see the doc
 * comment on `Badge` for the measurements.
 */
export const LEAD_STATUS_TONES: Record<LeadStatus, BadgeTone> = {
  NEW: "neutral",
  CONTACTED: "signal",
  INTERESTED: "amber",
  NEGOTIATION: "amber-strong",
  WON: "green",
  LOST: "coral",
};

export const CONNECTION_STATUS_TONES: Record<ConnectionStatus, BadgeTone> = {
  ACTIVE: "green",
  SUSPENDED: "amber",
  INACTIVE: "coral",
};

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return (
    <Badge tone={LEAD_STATUS_TONES[status]} dot>
      {LEAD_STATUS_LABELS[status]}
    </Badge>
  );
}

export function ConnectionStatusBadge({ status }: { status: ConnectionStatus }) {
  return (
    <Badge tone={CONNECTION_STATUS_TONES[status]} dot>
      {CONNECTION_STATUS_LABELS[status]}
    </Badge>
  );
}
