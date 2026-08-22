import { describe, expect, it } from "vitest";
import { LeadStatus } from "@/generated/prisma/enums";
import { isCallOutcomeStatus, resolveCallStatus } from "./resolve-call-status";

describe("resolveCallStatus", () => {
  it("bumps NEW to CONTACTED when no explicit outcome is given", () => {
    expect(resolveCallStatus(LeadStatus.NEW, undefined)).toBe(LeadStatus.CONTACTED);
  });

  it("leaves an already-CONTACTED lead as CONTACTED when no explicit outcome is given", () => {
    expect(resolveCallStatus(LeadStatus.CONTACTED, undefined)).toBe(LeadStatus.CONTACTED);
  });

  it("leaves a lead further along the pipeline unchanged when no explicit outcome is given", () => {
    expect(resolveCallStatus(LeadStatus.INTERESTED, undefined)).toBe(LeadStatus.INTERESTED);
    expect(resolveCallStatus(LeadStatus.NEGOTIATION, undefined)).toBe(LeadStatus.NEGOTIATION);
  });

  it("an explicit outcome always wins, even over a NEW lead", () => {
    expect(resolveCallStatus(LeadStatus.NEW, LeadStatus.WON)).toBe(LeadStatus.WON);
    expect(resolveCallStatus(LeadStatus.NEW, LeadStatus.LOST)).toBe(LeadStatus.LOST);
  });

  it("an explicit outcome always wins, even over a lead already further along", () => {
    expect(resolveCallStatus(LeadStatus.NEGOTIATION, LeadStatus.INTERESTED)).toBe(
      LeadStatus.INTERESTED,
    );
  });
});

describe("isCallOutcomeStatus", () => {
  it("is false for NEW and CONTACTED — not manually selectable in the Call form", () => {
    expect(isCallOutcomeStatus(LeadStatus.NEW)).toBe(false);
    expect(isCallOutcomeStatus(LeadStatus.CONTACTED)).toBe(false);
  });

  it("is true for the four selectable outcomes", () => {
    expect(isCallOutcomeStatus(LeadStatus.INTERESTED)).toBe(true);
    expect(isCallOutcomeStatus(LeadStatus.NEGOTIATION)).toBe(true);
    expect(isCallOutcomeStatus(LeadStatus.WON)).toBe(true);
    expect(isCallOutcomeStatus(LeadStatus.LOST)).toBe(true);
  });
});
