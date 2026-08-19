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

/*
 * Connection-status → colour lives in
 * `src/components/ui/status-badge.tsx` (`CONNECTION_STATUS_TONES`); see the
 * note in `src/lib/leads/constants.ts` for why Task 13 consolidated these.
 */
