import { describe, expect, it } from "vitest";
import {
  ConnectionStatus,
  ConnectionType,
  LeadSource,
  LeadStatus,
} from "../src/generated/prisma/enums";
import {
  isValidPhone,
  mapConnectionStatus,
  mapConnectionType,
  mapLeadSource,
  mapLeadStatus,
  parseDateOnly,
  parseMoneyTk,
  parseRequiredMoneyTk,
  requiredText,
} from "./seed-from-excel-mappings";

describe("mapLeadSource", () => {
  const cases: [string, LeadSource][] = [
    ["Facebook", LeadSource.FACEBOOK],
    ["Referral", LeadSource.REFERRAL],
    ["Walk-in", LeadSource.WALK_IN],
    ["Phone Call", LeadSource.PHONE_CALL],
    ["Website", LeadSource.WEBSITE],
    ["Visit", LeadSource.VISIT],
    ["Sales Booth", LeadSource.SALES_BOOTH],
    ["Other", LeadSource.OTHER],
  ];

  it.each(cases)("maps %s -> %s", (input, expected) => {
    expect(mapLeadSource(input)).toBe(expected);
  });

  it("is case-insensitive and trims whitespace", () => {
    expect(mapLeadSource("  FACEBOOK  ")).toBe(LeadSource.FACEBOOK);
    expect(mapLeadSource("sales booth")).toBe(LeadSource.SALES_BOOTH);
  });

  it("returns undefined for an unmapped value instead of throwing", () => {
    expect(mapLeadSource("Carrier Pigeon")).toBeUndefined();
    expect(mapLeadSource("")).toBeUndefined();
    expect(mapLeadSource(null)).toBeUndefined();
    expect(mapLeadSource(undefined)).toBeUndefined();
    expect(mapLeadSource(42)).toBeUndefined();
  });
});

describe("mapLeadStatus", () => {
  const cases: [string, LeadStatus][] = [
    ["New", LeadStatus.NEW],
    ["Contacted", LeadStatus.CONTACTED],
    ["Interested", LeadStatus.INTERESTED],
    ["Negotiation", LeadStatus.NEGOTIATION],
    ["Won", LeadStatus.WON],
    ["Lost", LeadStatus.LOST],
  ];

  it.each(cases)("maps %s -> %s", (input, expected) => {
    expect(mapLeadStatus(input)).toBe(expected);
  });

  it("returns undefined for an unmapped value instead of throwing", () => {
    expect(mapLeadStatus("Pending")).toBeUndefined();
    expect(mapLeadStatus("")).toBeUndefined();
  });
});

describe("mapConnectionType", () => {
  it("maps Home and Corporate", () => {
    expect(mapConnectionType("Home")).toBe(ConnectionType.HOME);
    expect(mapConnectionType("Corporate")).toBe(ConnectionType.CORPORATE);
  });

  it("returns undefined for an unmapped value", () => {
    expect(mapConnectionType("Business")).toBeUndefined();
  });
});

describe("mapConnectionStatus", () => {
  it("maps Active, Inactive, Suspended", () => {
    expect(mapConnectionStatus("Active")).toBe(ConnectionStatus.ACTIVE);
    expect(mapConnectionStatus("Inactive")).toBe(ConnectionStatus.INACTIVE);
    expect(mapConnectionStatus("Suspended")).toBe(ConnectionStatus.SUSPENDED);
  });

  it("returns undefined for an unmapped value", () => {
    expect(mapConnectionStatus("Pending")).toBeUndefined();
  });
});

describe("isValidPhone", () => {
  it("accepts real 11-digit Bangladeshi mobile numbers", () => {
    expect(isValidPhone("01712345678")).toBe(true);
    expect(isValidPhone("01912345678")).toBe(true);
  });

  it("accepts the sample-data X-masked placeholder format", () => {
    expect(isValidPhone("017XXXXXXXX")).toBe(true);
    expect(isValidPhone("019XXXXXXXX")).toBe(true);
  });

  it("rejects bad formats", () => {
    expect(isValidPhone("12345")).toBe(false); // too short
    expect(isValidPhone("02712345678")).toBe(false); // wrong prefix
    expect(isValidPhone("017123456789")).toBe(false); // too long
    expect(isValidPhone("abcdefghijk")).toBe(false); // non-numeric junk
    expect(isValidPhone("")).toBe(false);
    expect(isValidPhone(null)).toBe(false);
    expect(isValidPhone(undefined)).toBe(false);
    expect(isValidPhone(1712345678)).toBe(false); // wrong type
  });
});

describe("parseDateOnly", () => {
  it("parses a valid YYYY-MM-DD string", () => {
    const d = parseDateOnly("2026-08-05");
    expect(d).toBeInstanceOf(Date);
    expect(d?.toISOString()).toBe("2026-08-05T00:00:00.000Z");
  });

  it("passes through an actual Date instance", () => {
    const input = new Date("2026-08-05T00:00:00.000Z");
    expect(parseDateOnly(input)).toBe(input);
  });

  it("returns undefined for malformed or non-date input", () => {
    expect(parseDateOnly("08/05/2026")).toBeUndefined();
    expect(parseDateOnly("not a date")).toBeUndefined();
    expect(parseDateOnly("")).toBeUndefined();
    expect(parseDateOnly(null)).toBeUndefined();
    expect(parseDateOnly(undefined)).toBeUndefined();
    expect(parseDateOnly(12345)).toBeUndefined();
  });
});

describe("parseMoneyTk", () => {
  it("treats blank/null/undefined as 0", () => {
    expect(parseMoneyTk(null)).toBe(0);
    expect(parseMoneyTk(undefined)).toBe(0);
    expect(parseMoneyTk("")).toBe(0);
  });

  it("parses numeric and numeric-string values", () => {
    expect(parseMoneyTk(1000)).toBe(1000);
    expect(parseMoneyTk("1500")).toBe(1500);
    expect(parseMoneyTk(800.6)).toBe(801);
  });

  it("returns undefined for non-numeric garbage", () => {
    expect(parseMoneyTk("not a number")).toBeUndefined();
    expect(parseMoneyTk("Tk 1000")).toBeUndefined();
  });
});

describe("parseRequiredMoneyTk", () => {
  it("returns undefined for blank/null/undefined (unlike parseMoneyTk)", () => {
    expect(parseRequiredMoneyTk(null)).toBeUndefined();
    expect(parseRequiredMoneyTk(undefined)).toBeUndefined();
    expect(parseRequiredMoneyTk("")).toBeUndefined();
  });

  it("parses numeric and numeric-string values", () => {
    expect(parseRequiredMoneyTk(20000)).toBe(20000);
    expect(parseRequiredMoneyTk("15000")).toBe(15000);
  });

  it("returns undefined for non-numeric garbage", () => {
    expect(parseRequiredMoneyTk("lots")).toBeUndefined();
  });
});

describe("requiredText", () => {
  it("trims and returns non-empty strings", () => {
    expect(requiredText("  Rahim Uddin  ")).toBe("Rahim Uddin");
  });

  it("returns undefined for blank/non-string values", () => {
    expect(requiredText("")).toBeUndefined();
    expect(requiredText("   ")).toBeUndefined();
    expect(requiredText(null)).toBeUndefined();
    expect(requiredText(undefined)).toBeUndefined();
    expect(requiredText(42)).toBeUndefined();
  });
});
