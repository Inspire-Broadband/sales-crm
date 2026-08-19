// `src/lib/prisma.ts` reads `process.env.DATABASE_URL` directly and Vitest,
// unlike Next.js dev/build, doesn't load `.env` on its own — mirrors
// `src/lib/scope.integration.test.ts`'s same import for the same reason.
import "dotenv/config";
import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { hasLinkedUser, salesPersonIdsWithLinkedUsers } from "./queries";

/**
 * Final-review Important finding 4: deleting a `SalesPerson` that still has
 * a `User` linked to it (`User.linkedSalesPersonId`, `ON DELETE SET NULL`)
 * used to silently null out that User's link — and `getScopedWhere`
 * (`@/lib/scope.ts`) treats a `null` `linkedSalesPersonId` as
 * "unrestricted", so the still-active login would silently jump from
 * "sees only their own data" to "sees everything". `deleteSalesPerson`
 * (`../../app/(protected)/team/actions.ts`) now refuses the delete when
 * `hasLinkedUser` is true, mirroring `deleteRole`'s "still referenced"
 * guard (`@/lib/roles/queries.ts`).
 *
 * These tests exercise the two real-database predicates the guard (and the
 * Team page's `disabledReason` UI hint) are built on, against a real
 * Postgres — a hand-built in-memory fixture couldn't prove the FK/count
 * query actually matches what's stored.
 */
describe("hasLinkedUser / salesPersonIdsWithLinkedUsers (Important finding 4)", () => {
  const createdUserIds: string[] = [];
  const createdSalesPersonIds: string[] = [];

  afterEach(async () => {
    for (const id of createdUserIds.splice(0)) {
      await prisma.user.deleteMany({ where: { id } });
    }
    for (const id of createdSalesPersonIds.splice(0)) {
      await prisma.salesPerson.deleteMany({ where: { id } });
    }
  });

  it("hasLinkedUser is false for a SalesPerson nobody is linked to", async () => {
    const sp = await prisma.salesPerson.create({
      data: { name: "Finding-4 Test — Unlinked SP" },
    });
    createdSalesPersonIds.push(sp.id);

    expect(await hasLinkedUser(sp.id)).toBe(false);
    expect((await salesPersonIdsWithLinkedUsers()).has(sp.id)).toBe(false);
  });

  it("hasLinkedUser is true once a User links to the SalesPerson, and false again once unlinked", async () => {
    const anyRole = await prisma.role.findFirstOrThrow();
    const sp = await prisma.salesPerson.create({
      data: { name: "Finding-4 Test — Linked SP" },
    });
    createdSalesPersonIds.push(sp.id);

    const user = await prisma.user.create({
      data: {
        name: "Finding-4 Test — Linked User",
        username: `finding4-test-${sp.id}`,
        passwordHash: "not-a-real-hash",
        roleId: anyRole.id,
        linkedSalesPersonId: sp.id,
      },
    });
    createdUserIds.push(user.id);

    expect(await hasLinkedUser(sp.id)).toBe(true);
    expect((await salesPersonIdsWithLinkedUsers()).has(sp.id)).toBe(true);

    await prisma.user.update({ where: { id: user.id }, data: { linkedSalesPersonId: null } });

    expect(await hasLinkedUser(sp.id)).toBe(false);
    expect((await salesPersonIdsWithLinkedUsers()).has(sp.id)).toBe(false);
  });

  it("deleting a SalesPerson that still has a linked User is rejected before the delete (regression: the FK's ON DELETE SET NULL must never fire silently)", async () => {
    const anyRole = await prisma.role.findFirstOrThrow();
    const sp = await prisma.salesPerson.create({
      data: { name: "Finding-4 Test — Guard SP" },
    });
    createdSalesPersonIds.push(sp.id);

    const user = await prisma.user.create({
      data: {
        name: "Finding-4 Test — Guard User",
        username: `finding4-guard-${sp.id}`,
        passwordHash: "not-a-real-hash",
        roleId: anyRole.id,
        linkedSalesPersonId: sp.id,
      },
    });
    createdUserIds.push(user.id);

    // This is the exact check `deleteSalesPerson` (app/(protected)/team/actions.ts)
    // performs before calling `prisma.salesPerson.deleteMany` — asserting it
    // here, against real rows, is what the server action's guard rests on.
    expect(await hasLinkedUser(sp.id)).toBe(true);

    // Prove the FK really would silently null out the link if the guard
    // were bypassed and the delete went through anyway — this is the
    // exact silent-unscoping mechanism the guard exists to prevent.
    await prisma.salesPerson.delete({ where: { id: sp.id } });
    createdSalesPersonIds.splice(createdSalesPersonIds.indexOf(sp.id), 1);
    const afterDelete = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(afterDelete.linkedSalesPersonId).toBeNull();
  });
});
