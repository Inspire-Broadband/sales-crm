// See `src/lib/scope.integration.test.ts` for why this needs `dotenv/config`
// and a reachable Postgres (`DATABASE_URL`).
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LeadSource } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { contextForRole, ROLE_NAMES } from "@/lib/test-helpers/user-context";
import { buildExcelWorkbook } from "./export";

/**
 * Real-Prisma integration coverage for `buildExcelWorkbook`, complementing
 * `export.test.ts`'s pure row-shaping unit tests: proves the 3 sheets come
 * out with the right names/header layout against a real query, and that
 * scoping (`getScopedWhere`/`scopedSalesPersonWhere`) actually holds at
 * the query level for a linked Sales Agent — same "seed 2 SalesPeople,
 * assert cross-scope isolation, clean up only what we created" pattern as
 * `scope.integration.test.ts`. Unlike `@/lib/backup/json.test.ts`, this is
 * safe to run against the real (possibly dev-seeded) database: it only
 * ever adds 2 rows and deletes those same 2 rows, never wipes a table.
 */
describe("buildExcelWorkbook (real Prisma, scoped)", () => {
  let salesPersonA: { id: string };
  let salesPersonB: { id: string };
  let leadA: { id: string };
  let leadB: { id: string };

  beforeAll(async () => {
    salesPersonA = await prisma.salesPerson.create({ data: { name: "Task12 IT — Agent A" } });
    salesPersonB = await prisma.salesPerson.create({ data: { name: "Task12 IT — Agent B" } });

    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    leadA = await prisma.lead.create({
      data: {
        name: "Task12 IT — A Lead",
        phone: "01900000401",
        source: LeadSource.OTHER,
        salesPersonId: salesPersonA.id,
        entryDate: today,
      },
    });
    leadB = await prisma.lead.create({
      data: {
        name: "Task12 IT — B Lead",
        phone: "01900000402",
        source: LeadSource.OTHER,
        salesPersonId: salesPersonB.id,
        entryDate: today,
      },
    });
  });

  afterAll(async () => {
    await prisma.lead.deleteMany({ where: { id: { in: [leadA.id, leadB.id] } } });
    await prisma.salesPerson.deleteMany({ where: { id: { in: [salesPersonA.id, salesPersonB.id] } } });
  });

  it("builds a workbook with the 3 expected sheets, Lead Sheet carrying the exact 13-column header row", async () => {
    const adminCtx = contextForRole(ROLE_NAMES.ADMIN);
    const workbook = await buildExcelWorkbook(adminCtx);

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Lead Sheet",
      "Customer Sheet",
      "Sales Person",
    ]);

    const leadSheet = workbook.getWorksheet("Lead Sheet")!;
    const headerValues = leadSheet.getRow(1).values as unknown[];
    // ExcelJS's Row#values is 1-indexed (index 0 is always empty).
    expect(headerValues.slice(1)).toEqual([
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

  it("a linked Sales Agent's export contains their own lead but not a teammate's", async () => {
    const agentCtx = contextForRole(ROLE_NAMES.SALES_AGENT, { linkedSalesPersonId: salesPersonA.id });
    const workbook = await buildExcelWorkbook(agentCtx);

    const leadSheet = workbook.getWorksheet("Lead Sheet")!;
    const leadIds: unknown[] = [];
    leadSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return; // header
      leadIds.push(row.getCell(1).value);
    });

    expect(leadIds).toContain(leadA.id);
    expect(leadIds).not.toContain(leadB.id);

    const salesPersonSheet = workbook.getWorksheet("Sales Person")!;
    const spIds: unknown[] = [];
    salesPersonSheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      spIds.push(row.getCell(1).value);
    });
    expect(spIds).toEqual([salesPersonA.id]);
  });
});
