"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUserContext } from "@/lib/scope";

/**
 * Add/remove-only CRUD for `Area`/`BoothLocation` (`prisma/schema.prisma`)
 * — reference lists, not row-scoped by sales person (see
 * `@/lib/admin/areas/queries.ts`'s doc comment). No `requirePermission`
 * gating here yet — Task 10 retrofits RBAC (mapped to the `ADMIN_USERS`
 * feature per the plan) onto this route/these actions, same as every other
 * route in this task.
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

  await prisma.area.deleteMany({ where: { id } });
  revalidatePath("/admin/areas");
}

export async function addBoothLocation(formData: FormData): Promise<void> {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");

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

  await prisma.boothLocation.deleteMany({ where: { id } });
  revalidatePath("/admin/areas");
}
