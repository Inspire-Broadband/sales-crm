import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export interface UserListRow {
  id: string;
  name: string;
  username: string;
  mustChangePassword: boolean;
  role: { id: string; name: string };
  linkedSalesPerson: { id: string; name: string } | null;
}

export type UserMutationResult = { ok: true; id: string } | { ok: false; error: string };
export type UserDeleteResult = { ok: true } | { ok: false; error: string };

const DUPLICATE_USERNAME_MESSAGE = "এই Username ইতিমধ্যে ব্যবহৃত হয়েছে।";

function isUniqueUsernameViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

const listSelect = {
  id: true,
  name: true,
  username: true,
  mustChangePassword: true,
  role: { select: { id: true, name: true } },
  linkedSalesPerson: { select: { id: true, name: true } },
} as const;

/** Every `User`, newest first — the Admin Users list table. Never selects `passwordHash`. */
export async function listUsers(): Promise<UserListRow[]> {
  return prisma.user.findMany({
    select: listSelect,
    orderBy: { createdAt: "desc" },
  });
}

/** A single `User` by id (no `passwordHash`) — `null` if it doesn't exist. */
export async function getUserById(id: string): Promise<UserListRow | null> {
  return prisma.user.findUnique({ where: { id }, select: listSelect });
}

export interface CreateUserData {
  name: string;
  username: string;
  passwordHash: string;
  roleId: string;
  linkedSalesPersonId: string | null;
}

/**
 * Creates a `User` with `mustChangePassword: true` — an admin-created
 * account always starts forced through the change-password gate
 * (`src/app/change-password/`, Task 4), same as the seeded default admin
 * user, rather than letting an admin-chosen password stand indefinitely
 * unknown to its actual owner.
 */
export async function createUser(data: CreateUserData): Promise<UserMutationResult> {
  try {
    const user = await prisma.user.create({
      data: { ...data, mustChangePassword: true },
    });
    return { ok: true, id: user.id };
  } catch (error) {
    if (isUniqueUsernameViolation(error)) {
      return { ok: false, error: DUPLICATE_USERNAME_MESSAGE };
    }
    throw error;
  }
}

export interface UpdateUserData {
  name: string;
  username: string;
  /** `undefined` = leave the existing password unchanged. */
  passwordHash?: string;
  roleId: string;
  linkedSalesPersonId: string | null;
}

/**
 * Updates a `User`. When `passwordHash` is provided (the admin typed a new
 * password), also flips `mustChangePassword` back to `true` — an
 * admin-set password is, from the account owner's perspective, exactly
 * like a fresh reset, so they should be forced to pick their own on next
 * login rather than silently keep using one only the admin knows. Leaving
 * `passwordHash` unset (blank field — "don't change the password") leaves
 * `mustChangePassword` untouched.
 */
export async function updateUser(id: string, data: UpdateUserData): Promise<UserMutationResult> {
  try {
    await prisma.user.update({
      where: { id },
      data: {
        name: data.name,
        username: data.username,
        roleId: data.roleId,
        linkedSalesPersonId: data.linkedSalesPersonId,
        ...(data.passwordHash ? { passwordHash: data.passwordHash, mustChangePassword: true } : {}),
      },
    });
    return { ok: true, id };
  } catch (error) {
    if (isUniqueUsernameViolation(error)) {
      return { ok: false, error: DUPLICATE_USERNAME_MESSAGE };
    }
    throw error;
  }
}

export async function deleteUser(id: string): Promise<UserDeleteResult> {
  await prisma.user.deleteMany({ where: { id } });
  return { ok: true };
}
