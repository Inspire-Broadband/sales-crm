import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { isUniqueNamePhoneViolation, isUniqueSourceLeadIdViolation } from "./prisma-errors";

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

describe("isUniqueSourceLeadIdViolation", () => {
  it("recognizes a real driver-adapter P2002 on sourceLeadId", () => {
    expect(isUniqueSourceLeadIdViolation(driverAdapterUniqueError(["sourceLeadId"]))).toBe(true);
  });

  it("recognizes a classic-shape P2002 on sourceLeadId", () => {
    expect(isUniqueSourceLeadIdViolation(classicUniqueError(["sourceLeadId"]))).toBe(true);
  });

  it("returns false for a P2002 on a different column", () => {
    expect(isUniqueSourceLeadIdViolation(driverAdapterUniqueError(["id"]))).toBe(false);
  });

  it("returns false for a non-P2002 PrismaClientKnownRequestError", () => {
    const error = new Prisma.PrismaClientKnownRequestError("Not found", {
      code: "P2025",
      clientVersion: "7.9.1",
      meta: { driverAdapterError: { cause: { constraint: { fields: ["sourceLeadId"] } } } },
    });
    expect(isUniqueSourceLeadIdViolation(error)).toBe(false);
  });

  it("returns false for an unrelated error (e.g. a plain Error)", () => {
    expect(isUniqueSourceLeadIdViolation(new Error("boom"))).toBe(false);
  });

  it("returns false for a non-error value", () => {
    expect(isUniqueSourceLeadIdViolation(null)).toBe(false);
    expect(isUniqueSourceLeadIdViolation(undefined)).toBe(false);
  });
});

describe("isUniqueNamePhoneViolation", () => {
  it("recognizes a real driver-adapter P2002 on the compound (name, phone) constraint", () => {
    expect(isUniqueNamePhoneViolation(driverAdapterUniqueError(["name", "phone"]))).toBe(true);
  });

  it("recognizes a classic-shape P2002 on the compound (name, phone) constraint", () => {
    expect(isUniqueNamePhoneViolation(classicUniqueError(["name", "phone"]))).toBe(true);
  });

  it("recognizes the fields in either order", () => {
    expect(isUniqueNamePhoneViolation(classicUniqueError(["phone", "name"]))).toBe(true);
  });

  it("returns false for a P2002 on only one of the two columns", () => {
    expect(isUniqueNamePhoneViolation(driverAdapterUniqueError(["name"]))).toBe(false);
    expect(isUniqueNamePhoneViolation(driverAdapterUniqueError(["phone"]))).toBe(false);
  });

  it("returns false for a P2002 on an unrelated column", () => {
    expect(isUniqueNamePhoneViolation(driverAdapterUniqueError(["sourceLeadId"]))).toBe(false);
  });

  it("returns false for a non-P2002 PrismaClientKnownRequestError", () => {
    const error = new Prisma.PrismaClientKnownRequestError("Not found", {
      code: "P2025",
      clientVersion: "7.9.1",
      meta: { driverAdapterError: { cause: { constraint: { fields: ["name", "phone"] } } } },
    });
    expect(isUniqueNamePhoneViolation(error)).toBe(false);
  });

  it("returns false for an unrelated error (e.g. a plain Error)", () => {
    expect(isUniqueNamePhoneViolation(new Error("boom"))).toBe(false);
  });

  it("returns false for a non-error value", () => {
    expect(isUniqueNamePhoneViolation(null)).toBe(false);
    expect(isUniqueNamePhoneViolation(undefined)).toBe(false);
  });
});
