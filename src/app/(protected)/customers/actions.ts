"use server";

import { Feature } from "@/generated/prisma/enums";
import { isUniqueNamePhoneViolation } from "@/lib/customers/prisma-errors";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext, getScopedWhere } from "@/lib/scope";
import { customerSchema } from "@/lib/validation/customer";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { CustomerFormState } from "./customer-form-state";

const DUPLICATE_NAME_PHONE_MESSAGE =
  "এই নাম ও ফোন নম্বর দিয়ে আগেই একটা Customer আছে। একই নাম-ফোন দিয়ে দুইবার Customer যোগ করা যাবে না।";

const PERMISSION_ERROR_STATE: CustomerFormState = {
  error: "এই কাজটি করার permission আপনার নেই।",
  fieldErrors: {},
};

function readCustomerFormData(formData: FormData) {
  return {
    name: formData.get("name"),
    phone: formData.get("phone"),
    area: formData.get("area"),
    package: formData.get("package"),
    connectionType: formData.get("connectionType"),
    bill: formData.get("bill"),
    salesPersonId: formData.get("salesPersonId"),
    joinDate: formData.get("joinDate"),
    connStatus: formData.get("connStatus"),
    notes: formData.get("notes"),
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

/**
 * Resolves the `salesPersonId` a Customer write should be saved with —
 * same rule as Leads (`src/app/(protected)/leads/actions.ts`'s
 * `resolveSalesPersonId`): a linked Sales Agent's own id always wins over
 * whatever the form posted, so an agent can't attribute a customer to (or
 * keep editing under) a different salesperson than themselves.
 */
function resolveSalesPersonId(
  ctx: { linkedSalesPersonId: string | null },
  formValue: string | undefined,
) {
  return ctx.linkedSalesPersonId ?? formValue ?? null;
}

export async function createCustomer(
  _prevState: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.CUSTOMERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return PERMISSION_ERROR_STATE;
    throw error;
  }

  const parsed = customerSchema.safeParse(readCustomerFormData(formData));
  if (!parsed.success) {
    return { error: "ফর্মটি সঠিকভাবে পূরণ করুন।", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const data = parsed.data;

  try {
    await prisma.customer.create({
      data: {
        name: data.name,
        phone: data.phone,
        area: data.area ?? null,
        package: data.package ?? null,
        connectionType: data.connectionType,
        bill: data.bill,
        salesPersonId: resolveSalesPersonId(ctx, data.salesPersonId),
        joinDate: data.joinDate,
        connStatus: data.connStatus,
        notes: data.notes ?? null,
      },
    });
  } catch (error) {
    if (isUniqueNamePhoneViolation(error)) {
      return {
        error: DUPLICATE_NAME_PHONE_MESSAGE,
        fieldErrors: { phone: DUPLICATE_NAME_PHONE_MESSAGE },
      };
    }
    throw error;
  }

  revalidatePath("/customers");
  redirect("/customers");
}

/** Bind the customer id first (`updateCustomer.bind(null, id)`) for `useActionState`. */
export async function updateCustomer(
  id: string,
  _prevState: CustomerFormState,
  formData: FormData,
): Promise<CustomerFormState> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.CUSTOMERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) return PERMISSION_ERROR_STATE;
    throw error;
  }

  const parsed = customerSchema.safeParse(readCustomerFormData(formData));
  if (!parsed.success) {
    return { error: "ফর্মটি সঠিকভাবে পূরণ করুন।", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const data = parsed.data;

  // Scoped the same way as updateLead: a linked Sales Agent's updateMany
  // only ever matches rows that are already theirs. Deliberately does NOT
  // touch `sourceLeadId` — that link is system-managed by the Won→Customer
  // auto-conversion (`@/lib/customers/convert-lead-to-customer`), never
  // user-editable through this form.
  let result;
  try {
    result = await prisma.customer.updateMany({
      where: { id, ...getScopedWhere(ctx) },
      data: {
        name: data.name,
        phone: data.phone,
        area: data.area ?? null,
        package: data.package ?? null,
        connectionType: data.connectionType,
        bill: data.bill,
        salesPersonId: resolveSalesPersonId(ctx, data.salesPersonId),
        joinDate: data.joinDate,
        connStatus: data.connStatus,
        notes: data.notes ?? null,
      },
    });
  } catch (error) {
    if (isUniqueNamePhoneViolation(error)) {
      return {
        error: DUPLICATE_NAME_PHONE_MESSAGE,
        fieldErrors: { phone: DUPLICATE_NAME_PHONE_MESSAGE },
      };
    }
    throw error;
  }

  if (result.count === 0) {
    return {
      error: "এই Customer খুঁজে পাওয়া যায়নি, অথবা এটি আপনার scope-এর বাইরে।",
      fieldErrors: {},
    };
  }

  revalidatePath("/customers");
  redirect("/customers");
}

/** Bind the customer id (`deleteCustomer.bind(null, id)`) for use as a `<form action>`. */
export async function deleteCustomer(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.CUSTOMERS, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/customers");
    throw error;
  }

  // Scoped the same way as deleteLead: deleteMany only ever matches a row
  // that's already in ctx's scope, so this is a silent no-op (not an
  // error/leak) for an id outside it.
  await prisma.customer.deleteMany({ where: { id, ...getScopedWhere(ctx) } });

  revalidatePath("/customers");
  redirect("/customers");
}
