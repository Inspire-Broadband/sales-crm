import { describe, expect, it } from "vitest";
import { ConnectionStatus, ConnectionType } from "@/generated/prisma/enums";
import { customerSchema } from "./customer";

const baseInput = {
  name: "Rahim Uddin",
  phone: "01712345678",
};

describe("customerSchema — phone", () => {
  it("accepts a valid phone (same rule as leadSchema)", () => {
    const result = customerSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
  });

  it.each([
    ["too short", "0171234567"],
    ["too long", "017123456789"],
    ["doesn't start with 0", "11712345678"],
    ["contains letters", "0171234567a"],
  ])("rejects %s", (_label, phone) => {
    const result = customerSchema.safeParse({ ...baseInput, phone });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "phone")).toBe(true);
    }
  });

  it("rejects a missing phone", () => {
    const withoutPhone: Record<string, unknown> = { ...baseInput };
    delete withoutPhone.phone;
    const result = customerSchema.safeParse(withoutPhone);
    expect(result.success).toBe(false);
  });
});

describe("customerSchema — name", () => {
  it("rejects an empty name", () => {
    const result = customerSchema.safeParse({ ...baseInput, name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a whitespace-only name", () => {
    const result = customerSchema.safeParse({ ...baseInput, name: "   " });
    expect(result.success).toBe(false);
  });

  it("trims a valid name", () => {
    const result = customerSchema.safeParse({ ...baseInput, name: "  Rahim Uddin  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Rahim Uddin");
    }
  });
});

describe("customerSchema — default values", () => {
  it("defaults connectionType to HOME when omitted", () => {
    const result = customerSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.connectionType).toBe(ConnectionType.HOME);
    }
  });

  it("defaults connStatus to ACTIVE when omitted", () => {
    const result = customerSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.connStatus).toBe(ConnectionStatus.ACTIVE);
    }
  });

  it("defaults bill to 0 when omitted", () => {
    const result = customerSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.bill).toBe(0);
    }
  });

  it("defaults bill to 0 when given an empty string (blank form field)", () => {
    const result = customerSchema.safeParse({ ...baseInput, bill: "" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.bill).toBe(0);
    }
  });

  it("honors an explicit connectionType/connStatus/bill instead of the default", () => {
    const result = customerSchema.safeParse({
      ...baseInput,
      connectionType: ConnectionType.CORPORATE,
      connStatus: ConnectionStatus.SUSPENDED,
      bill: "800",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.connectionType).toBe(ConnectionType.CORPORATE);
      expect(result.data.connStatus).toBe(ConnectionStatus.SUSPENDED);
      expect(result.data.bill).toBe(800);
    }
  });

  it("rejects a negative bill", () => {
    const result = customerSchema.safeParse({ ...baseInput, bill: "-1" });
    expect(result.success).toBe(false);
  });

  it("accepts every ConnectionStatus enum value", () => {
    for (const connStatus of Object.values(ConnectionStatus)) {
      const result = customerSchema.safeParse({ ...baseInput, connStatus });
      expect(result.success).toBe(true);
    }
  });

  it("rejects a connStatus value outside the enum", () => {
    const result = customerSchema.safeParse({ ...baseInput, connStatus: "PENDING" });
    expect(result.success).toBe(false);
  });

  it("leaves area/package/salesPersonId/notes undefined when omitted (all optional)", () => {
    const result = customerSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.area).toBeUndefined();
      expect(result.data.package).toBeUndefined();
      expect(result.data.salesPersonId).toBeUndefined();
      expect(result.data.notes).toBeUndefined();
    }
  });
});

describe("customerSchema — joinDate", () => {
  it("defaults to today when omitted", () => {
    const before = Date.now();
    const result = customerSchema.safeParse(baseInput);
    const after = Date.now();
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.joinDate).toBeInstanceOf(Date);
      const joinDateMs = result.data.joinDate.getTime();
      expect(joinDateMs).toBeGreaterThanOrEqual(before);
      expect(joinDateMs).toBeLessThanOrEqual(after);
    }
  });

  it("defaults to today when given an empty string (blank form field)", () => {
    const result = customerSchema.safeParse({ ...baseInput, joinDate: "" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.joinDate).toBeInstanceOf(Date);
    }
  });

  it("honors a caller-supplied joinDate instead of defaulting to today", () => {
    const result = customerSchema.safeParse({ ...baseInput, joinDate: "2026-08-02" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.joinDate.toISOString().slice(0, 10)).toBe("2026-08-02");
    }
  });

  it("rejects a syntactically invalid joinDate rather than silently defaulting", () => {
    const result = customerSchema.safeParse({ ...baseInput, joinDate: "not-a-date" });
    expect(result.success).toBe(false);
  });
});

describe("customerSchema — no sourceLeadId field", () => {
  it("ignores a sourceLeadId posted by a form (system-managed, not user-editable)", () => {
    const result = customerSchema.safeParse({ ...baseInput, sourceLeadId: "lead-123" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect("sourceLeadId" in result.data).toBe(false);
    }
  });
});
