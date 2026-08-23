import { describe, expect, it } from "vitest";
import { ConnectionType, LeadStatus } from "@/generated/prisma/enums";
import { SALES_BOOTH_SOURCE_NAME } from "@/lib/leads/constants";
import { leadSchema, PHONE_REGEX } from "./lead";

const baseInput = {
  name: "Rahim Uddin",
  phone: "01712345678",
  source: "Facebook",
};

describe("PHONE_REGEX", () => {
  it("accepts an 11-digit number starting with 0", () => {
    expect(PHONE_REGEX.test("01712345678")).toBe(true);
  });

  it.each([
    ["too short", "0171234567"],
    ["too long", "017123456789"],
    ["doesn't start with 0", "11712345678"],
    ["contains letters", "0171234567a"],
    ["has a space", "0171 345678"],
    ["empty", ""],
  ])("rejects %s (%s)", (_label, value) => {
    expect(PHONE_REGEX.test(value)).toBe(false);
  });
});

describe("leadSchema — phone", () => {
  it("accepts a valid phone", () => {
    const result = leadSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
  });

  it.each([
    ["too short", "0171234567"],
    ["too long", "017123456789"],
    ["doesn't start with 0", "11712345678"],
    ["contains letters", "0171234567a"],
  ])("rejects %s", (_label, phone) => {
    const result = leadSchema.safeParse({ ...baseInput, phone });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "phone")).toBe(true);
    }
  });

  it("rejects a missing phone", () => {
    const withoutPhone: Record<string, unknown> = { ...baseInput };
    delete withoutPhone.phone;
    const result = leadSchema.safeParse(withoutPhone);
    expect(result.success).toBe(false);
  });
});

describe("leadSchema — name", () => {
  it("rejects an empty name", () => {
    const result = leadSchema.safeParse({ ...baseInput, name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a whitespace-only name", () => {
    const result = leadSchema.safeParse({ ...baseInput, name: "   " });
    expect(result.success).toBe(false);
  });

  it("trims a valid name", () => {
    const result = leadSchema.safeParse({ ...baseInput, name: "  Rahim Uddin  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Rahim Uddin");
    }
  });
});

describe("leadSchema — source", () => {
  // source is admin-editable free text now (@/lib/leads/constants.ts's doc
  // comment), not a fixed enum — any non-empty string is schema-valid; "is
  // this one of the currently-configured options" is enforced by the
  // <select> UI, not this schema (same as area/boothLocation).
  it("accepts an arbitrary non-empty source string", () => {
    const result = leadSchema.safeParse({ ...baseInput, source: "TikTok" });
    expect(result.success).toBe(true);
  });

  it("rejects an empty source", () => {
    const result = leadSchema.safeParse({ ...baseInput, source: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a whitespace-only source", () => {
    const result = leadSchema.safeParse({ ...baseInput, source: "   " });
    expect(result.success).toBe(false);
  });

  it("rejects a missing source", () => {
    const withoutSource: Record<string, unknown> = { ...baseInput };
    delete withoutSource.source;
    const result = leadSchema.safeParse(withoutSource);
    expect(result.success).toBe(false);
  });
});

describe("leadSchema — boothLocation conditional requirement", () => {
  it("requires boothLocation when source is exactly the SALES_BOOTH_SOURCE_NAME text", () => {
    const result = leadSchema.safeParse({ ...baseInput, source: SALES_BOOTH_SOURCE_NAME });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "boothLocation")).toBe(true);
    }
  });

  it("also requires boothLocation when it's provided but blank", () => {
    const result = leadSchema.safeParse({
      ...baseInput,
      source: SALES_BOOTH_SOURCE_NAME,
      boothLocation: "   ",
    });
    expect(result.success).toBe(false);
  });

  it("accepts the Sales Booth source when boothLocation is provided", () => {
    const result = leadSchema.safeParse({
      ...baseInput,
      source: SALES_BOOTH_SOURCE_NAME,
      boothLocation: "Mirpur 10 Booth",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.boothLocation).toBe("Mirpur 10 Booth");
    }
  });

  it("does not require boothLocation for any other source", () => {
    const result = leadSchema.safeParse({ ...baseInput, source: "Walk-in" });
    expect(result.success).toBe(true);
  });

  it("allows boothLocation to be set even when source isn't Sales Booth (just not required)", () => {
    const result = leadSchema.safeParse({
      ...baseInput,
      source: "Walk-in",
      boothLocation: "Some Booth",
    });
    expect(result.success).toBe(true);
  });
});

describe("leadSchema — default values", () => {
  it("defaults connectionType to HOME when omitted", () => {
    const result = leadSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.connectionType).toBe(ConnectionType.HOME);
    }
  });

  it("defaults status to NEW when omitted", () => {
    const result = leadSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe(LeadStatus.NEW);
    }
  });

  it("defaults value to 0 when omitted", () => {
    const result = leadSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.value).toBe(0);
    }
  });

  it("defaults value to 0 when given an empty string (blank form field)", () => {
    const result = leadSchema.safeParse({ ...baseInput, value: "" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.value).toBe(0);
    }
  });

  it("honors an explicit connectionType/status/value instead of the default", () => {
    const result = leadSchema.safeParse({
      ...baseInput,
      connectionType: ConnectionType.CORPORATE,
      status: LeadStatus.WON,
      value: "5000",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.connectionType).toBe(ConnectionType.CORPORATE);
      expect(result.data.status).toBe(LeadStatus.WON);
      expect(result.data.value).toBe(5000);
    }
  });

  it("rejects a negative value", () => {
    const result = leadSchema.safeParse({ ...baseInput, value: "-1" });
    expect(result.success).toBe(false);
  });

  it("leaves area/package/salesPersonId/followUpDate/notes undefined when omitted (all optional)", () => {
    const result = leadSchema.safeParse(baseInput);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.area).toBeUndefined();
      expect(result.data.package).toBeUndefined();
      expect(result.data.salesPersonId).toBeUndefined();
      expect(result.data.followUpDate).toBeUndefined();
      expect(result.data.notes).toBeUndefined();
    }
  });

  it("treats an empty-string followUpDate (blank date input) as omitted rather than an invalid date", () => {
    const result = leadSchema.safeParse({ ...baseInput, followUpDate: "" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.followUpDate).toBeUndefined();
    }
  });

  it("parses a valid followUpDate string into a Date", () => {
    const result = leadSchema.safeParse({ ...baseInput, followUpDate: "2026-09-01" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.followUpDate).toBeInstanceOf(Date);
    }
  });
});

describe('leadSchema — entryDate ("Added date")', () => {
  it("defaults to today when omitted (new lead)", () => {
    const before = Date.now();
    const result = leadSchema.safeParse(baseInput);
    const after = Date.now();
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.entryDate).toBeInstanceOf(Date);
      const entryDateMs = result.data.entryDate.getTime();
      expect(entryDateMs).toBeGreaterThanOrEqual(before);
      expect(entryDateMs).toBeLessThanOrEqual(after);
    }
  });

  it("defaults to today when given an empty string (blank form field)", () => {
    const before = Date.now();
    const result = leadSchema.safeParse({ ...baseInput, entryDate: "" });
    const after = Date.now();
    expect(result.success).toBe(true);
    if (result.success) {
      const entryDateMs = result.data.entryDate.getTime();
      expect(entryDateMs).toBeGreaterThanOrEqual(before);
      expect(entryDateMs).toBeLessThanOrEqual(after);
    }
  });

  it("honors a caller-supplied backdated value instead of defaulting to today", () => {
    const result = leadSchema.safeParse({ ...baseInput, entryDate: "2026-08-10" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.entryDate.toISOString().slice(0, 10)).toBe("2026-08-10");
    }
  });

  it("rejects a syntactically invalid entryDate rather than silently defaulting", () => {
    const result = leadSchema.safeParse({ ...baseInput, entryDate: "not-a-date" });
    expect(result.success).toBe(false);
  });
});
