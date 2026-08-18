import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { isUniquePhoneViolation, uniqueConstraintFields } from "./prisma-errors";

/**
 * Regression coverage for a bug caught by manually exercising `createLead`
 * against a real Postgres instance (see task-6-report.md): this app's
 * shared Prisma client (`src/lib/prisma.ts`) uses the `@prisma/adapter-pg`
 * driver adapter, and under that adapter a P2002 unique-constraint error's
 * `meta` does **not** carry the classic `target: string[]` shape — the
 * column list instead lives at `meta.driverAdapterError.cause.constraint.
 * fields`. The original `isUniquePhoneViolation` only checked `meta.target`,
 * so it silently failed to recognize a real duplicate-phone violation and
 * let the raw Prisma error escape as an unhandled 500 instead of the
 * friendly Bengali message. Fixed by checking both shapes.
 */
function driverAdapterUniqueError(fields: string[]): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "7.9.1",
    meta: { driverAdapterError: { cause: { constraint: { fields } } } },
  });
}

function classicUniqueError(target: string[]): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "7.9.1",
    meta: { target },
  });
}

describe("uniqueConstraintFields", () => {
  it("reads fields from the driver-adapter error shape (the one this app's real client actually throws)", () => {
    expect(uniqueConstraintFields(driverAdapterUniqueError(["phone"]))).toEqual(["phone"]);
  });

  it("falls back to the classic meta.target shape", () => {
    expect(uniqueConstraintFields(classicUniqueError(["phone"]))).toEqual(["phone"]);
  });

  it("returns an empty array when neither shape is present", () => {
    const error = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "7.9.1",
      meta: {},
    });
    expect(uniqueConstraintFields(error)).toEqual([]);
  });
});

describe("isUniquePhoneViolation", () => {
  it("recognizes a real driver-adapter P2002 on phone", () => {
    expect(isUniquePhoneViolation(driverAdapterUniqueError(["phone"]))).toBe(true);
  });

  it("recognizes a classic-shape P2002 on phone", () => {
    expect(isUniquePhoneViolation(classicUniqueError(["phone"]))).toBe(true);
  });

  it("returns false for a P2002 on a different column", () => {
    expect(isUniquePhoneViolation(driverAdapterUniqueError(["id"]))).toBe(false);
  });

  it("returns false for a non-P2002 PrismaClientKnownRequestError", () => {
    const error = new Prisma.PrismaClientKnownRequestError("Not found", {
      code: "P2025",
      clientVersion: "7.9.1",
      meta: { driverAdapterError: { cause: { constraint: { fields: ["phone"] } } } },
    });
    expect(isUniquePhoneViolation(error)).toBe(false);
  });

  it("returns false for an unrelated error (e.g. a plain Error)", () => {
    expect(isUniquePhoneViolation(new Error("boom"))).toBe(false);
  });

  it("returns false for a non-error value", () => {
    expect(isUniquePhoneViolation(null)).toBe(false);
    expect(isUniquePhoneViolation(undefined)).toBe(false);
    expect(isUniquePhoneViolation("phone")).toBe(false);
  });
});
