"use server";

import { prisma } from "@/lib/prisma";
import { scopedSalesPersonIdMatches } from "@/lib/team/queries";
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
 * Scoping: creating a brand-new roster entry is an Admin/Manager-only
 * action. The prototype's `renderTeam()` never even renders the "নতুন Sales
 * person" button once a scope (linked Sales Agent) is active — a linked
 * agent already *is* exactly one `SalesPerson` row; there's no "create
 * another one for myself" operation for them to perform. Enforced
 * server-side here (not just by hiding the button), per the "no
 * client-trusted authorization" rule — a linked agent's POST straight to
 * this action is rejected the same way a crafted request would be.
 */
export async function createSalesPerson(
  _prevState: SalesPersonFormState,
  formData: FormData,
): Promise<SalesPersonFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  if (ctx.linkedSalesPersonId) {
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
 * Scoping: unlike create/delete, a linked Sales Agent *is* allowed to
 * update their own name/phone and upsert their own month's target — this
 * is the "edit their own record" half of the scoping question raised in
 * Task 8's brief (`.superpowers/sdd/PLAN/task-8-brief.md`). It's enforced
 * via `scopedSalesPersonIdMatches(ctx, id)` *before* the `updateMany` runs
 * — NOT by spreading `{ id, ...scopedSalesPersonWhere(ctx) }` into the
 * `where` (see that helper's doc comment in `@/lib/team/queries.ts`: since
 * `SalesPerson` is scoped by the very same `id` field being looked up, that
 * spread's `id` key would silently clobber the literal one instead of
 * safely no-op'ing). An attempt to edit a different id than
 * `ctx.linkedSalesPersonId` returns the same "not found / out of scope"
 * error as every other scoped mutation in this app, without ever touching
 * the database.
 */
export async function updateSalesPerson(
  id: string,
  _prevState: SalesPersonFormState,
  formData: FormData,
): Promise<SalesPersonFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  if (!scopedSalesPersonIdMatches(ctx, id)) {
    return {
      error: "এই Sales person খুঁজে পাওয়া যায়নি, অথবা এটি আপনার scope-এর বাইরে।",
      fieldErrors: {},
    };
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

    // Only upsert the target when the update actually matched a row in
    // ctx's scope — an out-of-scope/nonexistent id must not create a
    // SalesTarget row for a SalesPerson the caller has no access to.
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
      error: "এই Sales person খুঁজে পাওয়া যায়নি, অথবা এটি আপনার scope-এর বাইরে।",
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
 * Scoped the same way as `updateSalesPerson`: a linked Sales Agent may
 * only upsert a target for their own `salesPersonId` — passing any other
 * id is a no-op (`{ ok: false }`), not a leak.
 */
export async function upsertSalesTarget(
  salesPersonId: string,
  month: string,
  targetAmount: number,
): Promise<{ ok: boolean }> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  if (ctx.linkedSalesPersonId && ctx.linkedSalesPersonId !== salesPersonId) {
    return { ok: false };
  }

  const parsed = salesTargetSchema.safeParse({ month, targetAmount });
  if (!parsed.success) {
    return { ok: false };
  }

  // Belt-and-braces: confirm the SalesPerson actually exists before
  // writing (the "theirs" half of scoping was already checked above via
  // the explicit id-equality guard, not by re-deriving a `where` fragment
  // here — see `scopedSalesPersonIdMatches`'s doc comment in
  // `@/lib/team/queries.ts` for why spreading `scopedSalesPersonWhere`
  // alongside a literal `id` is unsafe for this particular model). A
  // nonexistent id would otherwise still upsert a dangling SalesTarget
  // were it not for the FK constraint, but checking explicitly gives a
  // clean `{ ok: false }` instead of a thrown P2003.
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
 * Scoping: Admin/Manager only, same rationale as `createSalesPerson` — the
 * prototype never renders the delete icon at all once a scope is active,
 * and removing a `SalesPerson` also detaches (`ON DELETE SET NULL`) any
 * `User.linkedSalesPersonId`/`Lead.salesPersonId`/`Customer.salesPersonId`
 * pointing at it, which is roster management, not something a linked agent
 * should be able to do to themselves through this page.
 */
export async function deleteSalesPerson(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  if (ctx.linkedSalesPersonId) {
    redirect("/team");
  }

  await prisma.salesPerson.deleteMany({ where: { id } });

  revalidatePath("/team");
  redirect("/team");
}
