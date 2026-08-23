"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { Feature } from "@/generated/prisma/enums";
import { ForbiddenError, requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/scope";

/**
 * Add/remove-only CRUD for `Area`/`BoothLocation`/`LeadSource`/`Package`
 * (`prisma/schema.prisma`) — reference lists, not row-scoped by sales
 * person (see `@/lib/admin/areas/queries.ts`'s doc comment). Gated on `ADMIN_USERS`
 * (Task 10): the prototype nests Areas/Booths under its "Administration"
 * section alongside admin-user management, and the plan's Task 10 bullet
 * says exactly this — "use `ADMIN_USERS` permission for the Areas/Booths
 * admin page since the prototype nests it under Administration" — so this
 * reuses that feature rather than adding an eleventh `Feature` enum value.
 *
 * Mirrors the prototype's `addArea`/`deleteArea`/`addBooth`/`deleteBooth`
 * (`reference/inspire-broadband-crm.html`, ~line 1042): a duplicate add is
 * a silent no-op (not an error) — the prototype checks
 * `state.areas.includes(name)` before pushing; here the DB's `@unique`
 * constraint is the source of truth instead, so a P2002 from a
 * duplicate name is swallowed the same way rather than re-checked
 * client-side first (closes the same race a check-then-insert would leave
 * open).
 */

function isUniqueNameViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function addArea(formData: FormData): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  try {
    await prisma.area.create({ data: { name } });
  } catch (error) {
    if (!isUniqueNameViolation(error)) throw error;
  }

  revalidatePath("/admin/areas");
}

export async function deleteArea(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  await prisma.area.deleteMany({ where: { id } });
  revalidatePath("/admin/areas");
}

export async function addBoothLocation(formData: FormData): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  try {
    await prisma.boothLocation.create({ data: { name } });
  } catch (error) {
    if (!isUniqueNameViolation(error)) throw error;
  }

  revalidatePath("/admin/areas");
}

export async function deleteBoothLocation(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  await prisma.boothLocation.deleteMany({ where: { id } });
  revalidatePath("/admin/areas");
}

export async function addLeadSource(formData: FormData): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  try {
    await prisma.leadSource.create({ data: { name } });
  } catch (error) {
    if (!isUniqueNameViolation(error)) throw error;
  }

  revalidatePath("/admin/areas");
}

export async function deleteLeadSource(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  // Deliberately no check for leads currently using this source before
  // deleting — matches Area/BoothLocation (and the product decision this
  // was built against): existing leads keep whatever source text they were
  // saved with, a delete here only removes it from the suggestion/dropdown
  // list for NEW leads going forward.
  await prisma.leadSource.deleteMany({ where: { id } });
  revalidatePath("/admin/areas");
}

export async function addPackage(formData: FormData): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "write");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  try {
    await prisma.package.create({ data: { name } });
  } catch (error) {
    if (!isUniqueNameViolation(error)) throw error;
  }

  revalidatePath("/admin/areas");
}

export async function deletePackage(id: string): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

  try {
    requirePermission(ctx, Feature.ADMIN_USERS, "delete");
  } catch (error) {
    if (error instanceof ForbiddenError) redirect("/admin/areas");
    throw error;
  }

  await prisma.package.deleteMany({ where: { id } });
  revalidatePath("/admin/areas");
}
