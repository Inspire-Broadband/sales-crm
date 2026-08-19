"use server";

import { Feature } from "@/generated/prisma/enums";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { canManageSalesPeople, hasLinkedUser } from "@/lib/team/queries";
import { getCurrentUserContext } from "@/lib/scope";
import { salesPersonSchema, salesTargetSchema } from "@/lib/validation/sales-person";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { SalesPersonFormState } from "./team-form-state";

function readSalesPersonFormData(formData: FormData) {
  return {
    name: formData.get("name"),
    phone: formData.get("phone"),
  };
}

function readSalesTargetFormData(formData: FormData) {
  return {
    month: formData.get("targetMonth"),
    targetAmount: formData.get("targetAmount"),
  };
}

/** First field-level error per field name, keyed for `<input>`-adjacent display. */
function fieldErrorsOf(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

const SCOPE_ERROR_STATE: SalesPersonFormState = {
  error: "এই কাজটি আপনার scope-এর বাইরে।",
  fieldErrors: {},
};

/**
 * Creates a `SalesPerson` and, in the same transaction, upserts its target
 * for the month the form's "টার্গেট মাস" field carries — mirrors the
 * prototype's `spModal`/`saveSp()` (`reference/inspire-broadband-crm.html`),
 * which always writes both the person and that one month's target together
 * from a single form submit rather than as two separate flows.
 *
 * Scoping: `canManageSalesPeople(ctx)` (`@/lib/team/queries.ts`) — writing a
 * `SalesPerson` at all is Admin/Manager-only, per the prototype's
 * `renderTeam()` hiding add-sp/edit-sp/delete-sp behind the same
 * `${scope ? '' : ...}` conditional. Enforced server-side here (not just by
 * hiding the button), per the "no client-trusted authorization" rule — a
 * linked agent's POST straight to this action is rejected the same way a
 * crafted request would be.
 */
export async function createSalesPerson(
  _prevState: SalesPersonFormState,
  formData: FormData,
): Promise<SalesPersonFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.TEAM, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return SCOPE_ERROR_STATE;
    throw error;
  }

  if (!canManageSalesPeople(ctx)) {
    return SCOPE_ERROR_STATE;
  }

  const personParsed = salesPersonSchema.safeParse(readSalesPersonFormData(formData));
  const targetParsed = salesTargetSchema.safeParse(readSalesTargetFormData(formData));
  if (!personParsed.success || !targetParsed.success) {
    return {
      error: "ফর্মটি সঠিকভাবে পূরণ করুন।",
      fieldErrors: {
        ...(personParsed.success ? {} : fieldErrorsOf(personParsed.error)),
        ...(targetParsed.success ? {} : fieldErrorsOf(targetParsed.error)),
      },
    };
  }
  const person = personParsed.data;
  const target = targetParsed.data;

  await prisma.$transaction(async (tx) => {
    const created = await tx.salesPerson.create({
      data: { name: person.name, phone: person.phone ?? null },
    });
    await tx.salesTarget.upsert({
      where: { salesPersonId_month: { salesPersonId: created.id, month: target.month } },
      create: { salesPersonId: created.id, month: target.month, targetAmount: target.targetAmount },
      update: { targetAmount: target.targetAmount },
    });
  });

  revalidatePath("/team");
  redirect("/team");
}

/**
 * Bind the sales person id first (`updateSalesPerson.bind(null, id)`) so
 * the resulting function matches `useActionState`'s `(prevState, formData)`
 * signature — same as `updateLead`/`updateCustomer`.
 *
 * Scoping: Admin/Manager-only, same as `createSalesPerson`/`deleteSalesPerson`
 * — **not** "a linked agent may edit their own row". The prototype's
 * `renderTeam()` hides the edit-sp icon in the *same*
 * `${scope ? '' : ...}` conditional block as delete-sp (and add-sp), so a
 * scoped user gets zero write access to the roster, including their own
 * record — there is no separate UI path to `spModal`/`saveSp()` for them.
 * (An earlier version of this action allowed self-edit, reasoning that the
 * prototype "never forbids" it — that was wrong: it's forbidden by the
 * very same conditional as create/delete, just read less carefully. See
 * `.superpowers/sdd/PLAN/task-8-report.md`'s "Fix report" section.)
 */
export async function updateSalesPerson(
  id: string,
  _prevState: SalesPersonFormState,
  formData: FormData,
): Promise<SalesPersonFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.TEAM, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return SCOPE_ERROR_STATE;
    throw error;
  }

  if (!canManageSalesPeople(ctx)) {
    return SCOPE_ERROR_STATE;
  }

  const personParsed = salesPersonSchema.safeParse(readSalesPersonFormData(formData));
  const targetParsed = salesTargetSchema.safeParse(readSalesTargetFormData(formData));
  if (!personParsed.success || !targetParsed.success) {
    return {
      error: "ফর্মটি সঠিকভাবে পূরণ করুন।",
      fieldErrors: {
        ...(personParsed.success ? {} : fieldErrorsOf(personParsed.error)),
        ...(targetParsed.success ? {} : fieldErrorsOf(targetParsed.error)),
      },
    };
  }
  const person = personParsed.data;
  const target = targetParsed.data;

  const result = await prisma.$transaction(async (tx) => {
    const updateResult = await tx.salesPerson.updateMany({
      where: { id },
      data: { name: person.name, phone: person.phone ?? null },
    });

    // Only upsert the target when the update actually matched a row — a
    // nonexistent id must not create a dangling SalesTarget row.
    if (updateResult.count > 0) {
      await tx.salesTarget.upsert({
        where: { salesPersonId_month: { salesPersonId: id, month: target.month } },
        create: { salesPersonId: id, month: target.month, targetAmount: target.targetAmount },
        update: { targetAmount: target.targetAmount },
      });
    }

    return updateResult;
  });

  if (result.count === 0) {
    return {
      error: "এই Sales person খুঁজে পাওয়া যায়নি।",
      fieldErrors: {},
    };
  }

  revalidatePath("/team");
  redirect("/team");
}

/**
 * Standalone upsert on the `@@unique([salesPersonId, month])` key
 * (`prisma/schema.prisma`) — a true upsert, safe to call twice in a row for
 * the same `salesPersonId`+`month`: the first call creates the row, the
 * second updates `targetAmount` on the same row rather than erroring on
 * the unique constraint. `createSalesPerson`/`updateSalesPerson` above
 * already perform this same upsert inline (as part of one combined form
 * submit, matching the prototype's `saveSp()`); this export exists as its
 * own callable action per Task 8's brief, for flows that only need to
 * touch a target without touching the person's name/phone.
 *
 * Scoping: Admin/Manager-only, same as `updateSalesPerson` — a linked
 * agent gets `{ ok: false }` for *any* `salesPersonId`, including their
 * own, because the prototype has no target-editing UI path for a scoped
 * user at all (see `updateSalesPerson`'s doc comment above).
 */
export async function upsertSalesTarget(
  salesPersonId: string,
  month: string,
  targetAmount: number,
): Promise<{ ok: boolean }> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.TEAM, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return { ok: false };
    throw error;
  }

  if (!canManageSalesPeople(ctx)) {
    return { ok: false };
  }

  const parsed = salesTargetSchema.safeParse({ month, targetAmount });
  if (!parsed.success) {
    return { ok: false };
  }

  // Belt-and-braces: confirm the SalesPerson actually exists before
  // writing. A nonexistent id would otherwise still upsert a dangling
  // SalesTarget were it not for the FK constraint, but checking explicitly
  // gives a clean `{ ok: false }` instead of a thrown P2003.
  const owner = await prisma.salesPerson.findFirst({
    where: { id: salesPersonId },
    select: { id: true },
  });
  if (!owner) {
    return { ok: false };
  }

  await prisma.salesTarget.upsert({
    where: { salesPersonId_month: { salesPersonId, month: parsed.data.month } },
    create: { salesPersonId, month: parsed.data.month, targetAmount: parsed.data.targetAmount },
    update: { targetAmount: parsed.data.targetAmount },
  });

  revalidatePath("/team");
  return { ok: true };
}

/**
 * Bind the sales person id (`deleteSalesPerson.bind(null, id)`) for use as
 * a `<form action>` — same pattern as `deleteLead`/`deleteCustomer`.
 *
 * Scoping: Admin/Manager only, same rationale as `createSalesPerson`/
 * `updateSalesPerson` — the prototype never renders the delete icon at all
 * once a scope is active, and removing a `SalesPerson` also detaches
 * (`ON DELETE SET NULL`) any `User.linkedSalesPersonId`/
 * `Lead.salesPersonId`/`Customer.salesPersonId` pointing at it, which is
 * roster management, not something a linked agent should be able to do to
 * themselves through this page.
 *
 * Guard: refuses to delete a `SalesPerson` that still has a `User` linked
 * to it (`User.linkedSalesPersonId`), mirroring `deleteRole`'s
 * "still referenced" guard in `@/lib/roles/queries.ts`. Without this, the
 * FK's `ON DELETE SET NULL` would silently null out that User's
 * `linkedSalesPersonId` — and `getScopedWhere` (`@/lib/scope.ts`) treats a
 * `null` `linkedSalesPersonId` as "unrestricted", so a departed
 * salesperson's roster row being deleted would silently promote their
 * still-active login from "sees only their own data" to "sees everything",
 * with no UI signal. The Team page (`page.tsx`) additionally disables the
 * delete control up front for such a row (via
 * `salesPersonIdsWithLinkedUsers`), but this check is the one that actually
 * matters — never trust the client-side hiding alone.
 */
export async function deleteSalesPerson(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.TEAM, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/team");
    throw error;
  }

  if (!canManageSalesPeople(ctx)) {
    redirect("/team");
  }

  if (await hasLinkedUser(id)) {
    // Reject rather than let the FK's ON DELETE SET NULL silently unscope
    // a live login — see the doc comment above. Same "redirect back
    // without performing the mutation" idiom `deleteUserAction`'s
    // self-delete guard uses (`admin/users/actions.ts`); the Team page's
    // `disabledReason` hint is what actually surfaces the "why" to the
    // admin, same as `DeleteUserButton`'s self-delete `disabledReason`.
    redirect("/team");
  }

  await prisma.salesPerson.deleteMany({ where: { id } });

  revalidatePath("/team");
  redirect("/team");
}
