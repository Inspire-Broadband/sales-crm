import { describe, expect, it } from "vitest";
import {
  ConnectionStatus,
  LeadSource,
  LeadStatus,
} from "@/generated/prisma/enums";
import {
  customerToSheetRow,
  leadToSheetRow,
  salesPersonToSheetRow,
  type CustomerForExport,
  type LeadForExport,
} from "./export";

describe("leadToSheetRow", () => {
  const baseLead: LeadForExport = {
    id: "lead-1",
    name: "Karim Rahman",
    phone: "01712345678",
    area: "Gulshan",
    package: "20 Mbps",
    source: LeadSource.WALK_IN,
    salesPerson: { name: "Rahim" },
    status: LeadStatus.WON,
    followUpDate: new Date("2026-08-20T00:00:00.000Z"),
    value: 1500,
    entryDate: new Date("2026-08-01T00:00:00.000Z"),
    notes: "Follow up next week",
    followUpHistory: [
      { date: new Date("2026-08-05T00:00:00.000Z"), setOn: new Date("2026-08-01T00:00:00.000Z"), note: null },
      {
        date: new Date("2026-08-20T00:00:00.000Z"),
        setOn: new Date("2026-08-06T00:00:00.000Z"),
        note: "Rescheduled by customer",
      },
    ],
  };

  it("matches the exact 13-column layout from the prototype's exportToExcel(), in order", () => {
    const row = leadToSheetRow(baseLead);
    expect(Object.keys(row)).toEqual([
      "Lead ID",
      "Customer Name",
      "Phone",
      "Area",
      "Package",
      "Lead Source",
      "Sales Person",
      "Status",
      "Follow-up Date",
      "Probable Sale (Tk)",
      "Entry Date",
      "Notes",
      "Follow-up History",
    ]);
  });

  it("maps enum values to their human-readable labels, not raw enum names", () => {
    const row = leadToSheetRow(baseLead);
    expect(row["Lead Source"]).toBe("Walk-in");
    expect(row["Status"]).toBe("Won");
  });

  it("formats dates as plain YYYY-MM-DD strings", () => {
    const row = leadToSheetRow(baseLead);
    expect(row["Follow-up Date"]).toBe("2026-08-20");
    expect(row["Entry Date"]).toBe("2026-08-01");
  });

  it("serializes Follow-up History as a JSON string of {date, setOn, note?} rows", () => {
    const row = leadToSheetRow(baseLead);
    expect(JSON.parse(row["Follow-up History"])).toEqual([
      { date: "2026-08-05", setOn: "2026-08-01" },
      { date: "2026-08-20", setOn: "2026-08-06", note: "Rescheduled by customer" },
    ]);
  });

  it("blanks out Follow-up Date, Area, Package, Notes, Sales Person for a lead missing them, rather than throwing or writing 'null'", () => {
    const row = leadToSheetRow({
      ...baseLead,
      area: null,
      package: null,
      salesPerson: null,
      followUpDate: null,
      notes: null,
      followUpHistory: [],
    });
    expect(row["Area"]).toBe("");
    expect(row["Package"]).toBe("");
    expect(row["Sales Person"]).toBe("");
    expect(row["Follow-up Date"]).toBe("");
    expect(row["Notes"]).toBe("");
    expect(row["Follow-up History"]).toBe("[]");
  });
});

describe("customerToSheetRow", () => {
  const baseCustomer: CustomerForExport = {
    id: "cust-1",
    name: "Karim Rahman",
    phone: "01712345678",
    area: "Gulshan",
    package: "20 Mbps",
    bill: 1200,
    salesPerson: { name: "Rahim" },
    joinDate: new Date("2026-08-02T00:00:00.000Z"),
    connStatus: ConnectionStatus.ACTIVE,
    notes: null,
  };

  it("matches the exact 10-column layout from the prototype's exportToExcel(), in order", () => {
    const row = customerToSheetRow(baseCustomer);
    expect(Object.keys(row)).toEqual([
      "Customer ID",
      "Customer Name",
      "Phone",
      "Area",
      "Package",
      "Monthly Bill (Tk)",
      "Sales Person",
      "Join Date",
      "Connection Status",
      "Notes",
    ]);
  });

  it("maps ConnectionStatus to its label", () => {
    expect(customerToSheetRow(baseCustomer)["Connection Status"]).toBe("Active");
  });
});

describe("salesPersonToSheetRow", () => {
  it("matches the exact 10-column layout from the prototype's exportToExcel(), in order", () => {
    const row = salesPersonToSheetRow(
      { id: "sp-1", name: "Rahim", phone: "01711111111" },
      "2026-08",
      { target: 100000, totalLeads: 10, won: 4, lost: 2, achieved: 60000, achievementPct: 60 },
    );
    expect(Object.keys(row)).toEqual([
      "Sales Person ID",
      "Name",
      "Phone",
      "Target Month",
      "Monthly Target (Tk)",
      "Total Leads",
      "Won",
      "Lost",
      "Achieved (Tk)",
      "Achievement %",
    ]);
    expect(row).toMatchObject({
      "Sales Person ID": "sp-1",
      Name: "Rahim",
      Phone: "01711111111",
      "Target Month": "2026-08",
      "Monthly Target (Tk)": 100000,
      "Total Leads": 10,
      Won: 4,
      Lost: 2,
      "Achieved (Tk)": 60000,
      "Achievement %": 60,
    });
  });
});
