import { ConnectionStatus } from "@/generated/prisma/enums";

/**
 * `ConnectionType` display labels/order (`CONNECTION_TYPE_LABELS`,
 * `CONNECTION_TYPE_ORDER`) live in `@/lib/leads/constants` — that enum is
 * shared between `Lead` and `Customer`, so the Customer form imports them
 * from there directly rather than duplicating the same two Home/Corporate
 * entries in a second file.
 */

export const CONNECTION_STATUS_LABELS: Record<ConnectionStatus, string> = {
  [ConnectionStatus.ACTIVE]: "Active",
  [ConnectionStatus.INACTIVE]: "Inactive",
  [ConnectionStatus.SUSPENDED]: "Suspended",
};

/** Matches the prototype's `customerModal` `<select>` option order. */
export const CONNECTION_STATUS_ORDER: ConnectionStatus[] = [
  ConnectionStatus.ACTIVE,
  ConnectionStatus.INACTIVE,
  ConnectionStatus.SUSPENDED,
];

/**
 * Badge color classes per connection status, using this app's Tailwind
 * theme tokens (`src/app/globals.css`) — same approach as
 * `LEAD_STATUS_BADGE_CLASSES` (`src/lib/leads/constants.ts`). The prototype
 * (`reference/inspire-broadband-crm.html`'s `renderCustomers()`) reuses the
 * Lead status badge classes wholesale (`st-Won` for Active, `st-Lost` for
 * anything else); this keeps its own three-way mapping instead, so
 * Suspended gets a distinct (amber) treatment rather than being lumped in
 * with Inactive under one "not active" color — Task 13 does the full visual
 * polish pass, this is "reasonably close, not pixel-perfect".
 */
export const CONNECTION_STATUS_BADGE_CLASSES: Record<ConnectionStatus, string> = {
  [ConnectionStatus.ACTIVE]: "bg-green-tint text-green",
  [ConnectionStatus.INACTIVE]: "bg-coral-tint text-coral",
  [ConnectionStatus.SUSPENDED]: "bg-amber-tint text-ink-soft",
};
