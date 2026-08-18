import { ConnectionStatus, type ConnectionType, LeadStatus } from "@/generated/prisma/enums";
import { isUniqueNamePhoneViolation, isUniqueSourceLeadIdViolation } from "./prisma-errors";

/** The subset of a (just-updated) `Lead`'s fields this conversion needs. */
export interface LeadForConversion {
  id: string;
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  connectionType: ConnectionType;
  salesPersonId: string | null;
  status: LeadStatus;
}

interface CustomerCreateData {
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  connectionType: ConnectionType;
  salesPersonId: string | null;
  bill: number;
  joinDate: Date;
  connStatus: ConnectionStatus;
  sourceLeadId: string;
}

/**
 * The subset of a Prisma client (or `prisma.$transaction`'s `tx`) this
 * function needs, so tests can pass an in-memory stub instead of a real
 * database connection — same dependency-injection pattern as
 * `DuplicateLeadLookup` (`src/lib/leads/check-phone.ts`). A real
 * `Prisma.TransactionClient`'s `customer.findFirst`/`customer.create`
 * satisfy this structurally, so no adapting is needed at the call site in
 * `src/app/(protected)/leads/actions.ts`.
 */
export interface ConvertLeadToCustomerDb {
  customer: {
    findFirst: (args: {
      where: { name: string; phone: string };
      select: { id: true };
    }) => Promise<{ id: string } | null>;
    create: (args: { data: CustomerCreateData }) => Promise<{ id: string }>;
  };
}

export type ConvertLeadToCustomerResult =
  { created: true } | { created: false; reason: "not-won" | "existing-duplicate" | "lost-race" };

/**
 * Won→Customer auto-conversion (Task 7). Called from inside `updateLead`'s
 * `prisma.$transaction`, right after the scoped `lead.updateMany` succeeds,
 * with the same `tx` handle — see
 * `src/app/(protected)/leads/actions.ts`.
 *
 * Behavior (matches the prototype's `saveLead()` — see
 * `reference/inspire-broadband-crm.html`:
 * `if(data.status==='Won' && !state.customers.some(c=>c.name===l.name && c.phone===l.phone))`):
 *
 * - No-ops (`{ created: false, reason: "not-won" }`) unless `lead.status`
 *   is `WON` — callers are free to invoke this unconditionally after every
 *   Lead update rather than gating on status themselves.
 * - Duplicate protection is a global `name` + `phone` existence check —
 *   deliberately **not** scoped by `salesPersonId` — so two different
 *   salespeople can't each end up with their own Customer row for the same
 *   real-world subscriber (`{ created: false, reason: "existing-duplicate" }`).
 * - Copies `name, phone, area, package, connectionType, salesPersonId` from
 *   the lead; sets `bill: 0` (left for the user to fill in later),
 *   `joinDate: today`, `connStatus: ACTIVE`, and links `sourceLeadId: lead.id`.
 *
 * Race safety: this whole check-then-create runs inside the caller's
 * `prisma.$transaction`, but a transaction alone doesn't serialize two
 * *concurrent* transactions' check-then-insert against each other under
 * Postgres's default Read Committed isolation — both could pass the
 * `findFirst` before either commits its `create`. Two different races are
 * closed at the database level, not by the `findFirst` pre-check alone:
 *
 * 1. Two concurrent "mark Won" transactions on the *same* Lead: closed by
 *    `Customer.sourceLeadId` being `@unique` (`prisma/schema.prisma`) — the
 *    loser's `create` fails with a P2002 on `sourceLeadId`
 *    (`isUniqueSourceLeadIdViolation`).
 * 2. Two concurrent "mark Won" transactions on *different* Leads that
 *    happen to share the same `name`+`phone`: closed by
 *    `@@unique([name, phone])` on `Customer` — the loser's `create` fails
 *    with a P2002 on the compound `(name, phone)` constraint
 *    (`isUniqueNamePhoneViolation`).
 *
 * Either violation is caught below and treated as
 * `{ created: false, reason: "lost-race" }` rather than rethrown — the
 * winner's Customer row is the one that sticks, and the loser's
 * transaction still commits (the Lead status update it's paired with is
 * unaffected).
 */
export async function convertLeadToCustomerIfWon(
  db: ConvertLeadToCustomerDb,
  lead: LeadForConversion,
  today: Date = new Date(),
): Promise<ConvertLeadToCustomerResult> {
  if (lead.status !== LeadStatus.WON) {
    return { created: false, reason: "not-won" };
  }

  const existing = await db.customer.findFirst({
    where: { name: lead.name, phone: lead.phone },
    select: { id: true },
  });
  if (existing) {
    return { created: false, reason: "existing-duplicate" };
  }

  try {
    await db.customer.create({
      data: {
        name: lead.name,
        phone: lead.phone,
        area: lead.area,
        package: lead.package,
        connectionType: lead.connectionType,
        salesPersonId: lead.salesPersonId,
        bill: 0,
        joinDate: today,
        connStatus: ConnectionStatus.ACTIVE,
        sourceLeadId: lead.id,
      },
    });
  } catch (error) {
    if (isUniqueSourceLeadIdViolation(error) || isUniqueNamePhoneViolation(error)) {
      return { created: false, reason: "lost-race" };
    }
    throw error;
  }

  return { created: true };
}
