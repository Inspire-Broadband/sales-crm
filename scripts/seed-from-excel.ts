/**
 * One-off sample-data bootstrap script.
 *
 * NOT an in-app feature: run manually once (per environment) via
 *   npx tsx scripts/seed-from-excel.ts [path-to-xlsx]
 * to load the sample Leads/Customers/Sales Team data from the reference
 * spreadsheet into the database, so local dev and initial deployment
 * have realistic starting data.
 *
 * Defaults to reference/inspire-broadband-crm-sample-data (1).xlsx if no
 * path argument is given.
 *
 * Row-level problems (bad phone format, unmapped enum string, missing
 * required field) are logged to stderr with the sheet name + row number
 * and the row is skipped — the script always finishes and prints a
 * summary count rather than crashing on the first bad row.
 */
import "dotenv/config";
import path from "node:path";
import ExcelJS from "exceljs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  mapConnectionStatus,
  mapConnectionType,
  mapLeadSource,
  mapLeadStatus,
  isValidPhone,
  parseDateOnly,
  parseMoneyTk,
  parseRequiredMoneyTk,
  requiredText,
  optionalText,
} from "./seed-from-excel-mappings";

const DEFAULT_XLSX_PATH =
  "reference/inspire-broadband-crm-sample-data (1).xlsx";

interface Summary {
  salesPersonsImported: number;
  salesPersonsSkipped: number;
  leadsImported: number;
  leadsSkipped: number;
  customersImported: number;
  customersSkipped: number;
  areasSeeded: number;
}

function logRowError(sheetName: string, rowNumber: number, message: string) {
  console.error(`[${sheetName}] row ${rowNumber}: ${message}`);
}

/**
 * Finds the header row within the first `searchRows` rows of a sheet by
 * looking for a cell that exactly matches `firstExpectedHeader`
 * (case-insensitive). The sample workbook has a merged title row and a
 * blank row above the real header row, so the header isn't always row 1.
 */
function findHeaderRow(
  sheet: ExcelJS.Worksheet,
  firstExpectedHeader: string,
  searchRows = 10,
): ExcelJS.Row {
  const target = firstExpectedHeader.trim().toLowerCase();
  const max = Math.min(searchRows, sheet.rowCount);
  for (let r = 1; r <= max; r++) {
    const row = sheet.getRow(r);
    const firstCell = row.getCell(1).value;
    if (typeof firstCell === "string" && firstCell.trim().toLowerCase() === target) {
      return row;
    }
  }
  throw new Error(
    `Could not find header row starting with "${firstExpectedHeader}" in sheet "${sheet.name}" (searched first ${max} rows)`,
  );
}

/** Builds a { headerName: columnIndex } map from a header row. */
function buildHeaderMap(headerRow: ExcelJS.Row): Record<string, number> {
  const map: Record<string, number> = {};
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    if (typeof cell.value === "string" && cell.value.trim().length > 0) {
      map[cell.value.trim()] = colNumber;
    }
  });
  return map;
}

function cell(row: ExcelJS.Row, headerMap: Record<string, number>, name: string): unknown {
  const col = headerMap[name];
  if (col === undefined) return undefined;
  return row.getCell(col).value;
}

/** True if every cell in the row is null/undefined/empty-string. */
function isBlankRow(row: ExcelJS.Row): boolean {
  let blank = true;
  row.eachCell({ includeEmpty: true }, (c) => {
    if (c.value !== null && c.value !== undefined && c.value !== "") {
      blank = false;
    }
  });
  return blank;
}

function getSheetOrThrow(
  workbook: ExcelJS.Workbook,
  name: string,
): ExcelJS.Worksheet {
  const sheet = workbook.getWorksheet(name);
  if (!sheet) {
    throw new Error(`Workbook is missing expected sheet "${name}"`);
  }
  return sheet;
}

async function importSalesTeam(
  prisma: PrismaClient,
  workbook: ExcelJS.Workbook,
  month: string,
  summary: Summary,
): Promise<Map<string, string>> {
  const sheetName = "Sales Team";
  const sheet = getSheetOrThrow(workbook, sheetName);
  const headerRow = findHeaderRow(sheet, "Sales Person");
  const headerMap = buildHeaderMap(headerRow);
  const nameToId = new Map<string, string>();

  for (let r = headerRow.number + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (isBlankRow(row)) continue;

    try {
      const name = requiredText(cell(row, headerMap, "Sales Person"));
      if (!name) {
        throw new Error(`missing "Sales Person"`);
      }
      const phoneRaw = cell(row, headerMap, "Phone");
      const phone = optionalText(phoneRaw);
      if (phone !== undefined && !isValidPhone(phone)) {
        throw new Error(`invalid phone format "${String(phoneRaw)}"`);
      }
      const targetAmount = parseRequiredMoneyTk(
        cell(row, headerMap, "This Month Target (Tk)"),
      );
      if (targetAmount === undefined) {
        throw new Error(
          `invalid/missing "This Month Target (Tk)" value "${String(cell(row, headerMap, "This Month Target (Tk)"))}"`,
        );
      }

      // No unique constraint on SalesPerson.name in the schema, so we
      // implement upsert-by-name manually: look up an existing person
      // with this exact name, update their phone if found, else create.
      const existing = await prisma.salesPerson.findFirst({
        where: { name },
      });
      const salesPerson = existing
        ? await prisma.salesPerson.update({
            where: { id: existing.id },
            data: { phone: phone ?? existing.phone },
          })
        : await prisma.salesPerson.create({
            data: { name, phone: phone ?? null },
          });

      await prisma.salesTarget.upsert({
        where: {
          salesPersonId_month: {
            salesPersonId: salesPerson.id,
            month,
          },
        },
        update: { targetAmount },
        create: {
          salesPersonId: salesPerson.id,
          month,
          targetAmount,
        },
      });

      nameToId.set(name, salesPerson.id);
      summary.salesPersonsImported++;
    } catch (err) {
      summary.salesPersonsSkipped++;
      logRowError(sheetName, r, err instanceof Error ? err.message : String(err));
    }
  }

  return nameToId;
}

async function importLeads(
  prisma: PrismaClient,
  workbook: ExcelJS.Workbook,
  salesPersonByName: Map<string, string>,
  areas: Set<string>,
  summary: Summary,
): Promise<void> {
  const sheetName = "Leads";
  const sheet = getSheetOrThrow(workbook, sheetName);
  const headerRow = findHeaderRow(sheet, "Added Date");
  const headerMap = buildHeaderMap(headerRow);

  for (let r = headerRow.number + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (isBlankRow(row)) continue;

    try {
      const name = requiredText(cell(row, headerMap, "Customer Name"));
      if (!name) throw new Error(`missing "Customer Name"`);

      const phoneRaw = cell(row, headerMap, "Phone");
      if (!isValidPhone(phoneRaw)) {
        throw new Error(`invalid phone format "${String(phoneRaw)}"`);
      }
      const phone = phoneRaw as string;

      const entryDate = parseDateOnly(cell(row, headerMap, "Added Date"));
      if (!entryDate) {
        throw new Error(
          `invalid/missing "Added Date" value "${String(cell(row, headerMap, "Added Date"))}"`,
        );
      }

      const sourceRaw = cell(row, headerMap, "Lead Source");
      const source = mapLeadSource(sourceRaw);
      if (!source) {
        throw new Error(`unmapped Lead Source value "${String(sourceRaw)}"`);
      }

      const statusRaw = cell(row, headerMap, "Status");
      const status = mapLeadStatus(statusRaw);
      if (!status) {
        throw new Error(`unmapped Status value "${String(statusRaw)}"`);
      }

      const connectionTypeRaw = cell(row, headerMap, "Connection Type");
      const connectionType = mapConnectionType(connectionTypeRaw);
      if (!connectionType) {
        throw new Error(
          `unmapped Connection Type value "${String(connectionTypeRaw)}"`,
        );
      }

      const value = parseMoneyTk(cell(row, headerMap, "Probable Sale (Tk)"));
      if (value === undefined) {
        throw new Error(
          `invalid "Probable Sale (Tk)" value "${String(cell(row, headerMap, "Probable Sale (Tk)"))}"`,
        );
      }

      const followUpDateRaw = cell(row, headerMap, "Follow-up Date");
      let followUpDate: Date | undefined;
      if (optionalText(followUpDateRaw) !== undefined || followUpDateRaw instanceof Date) {
        followUpDate = parseDateOnly(followUpDateRaw);
        if (!followUpDate) {
          throw new Error(
            `invalid "Follow-up Date" value "${String(followUpDateRaw)}"`,
          );
        }
      }

      const area = optionalText(cell(row, headerMap, "Area"));
      if (area) areas.add(area);

      const salesPersonName = optionalText(cell(row, headerMap, "Sales Person"));
      let salesPersonId: string | undefined;
      if (salesPersonName) {
        salesPersonId = salesPersonByName.get(salesPersonName);
        if (!salesPersonId) {
          console.error(
            `[${sheetName}] row ${r}: unknown Sales Person "${salesPersonName}" — importing lead without a linked sales person`,
          );
        }
      }

      await prisma.lead.create({
        data: {
          name,
          phone,
          area: area ?? null,
          package: optionalText(cell(row, headerMap, "Package")) ?? null,
          source,
          connectionType,
          salesPersonId: salesPersonId ?? null,
          status,
          followUpDate: followUpDate ?? null,
          value,
          entryDate,
          notes: optionalText(cell(row, headerMap, "Notes")) ?? null,
        },
      });

      summary.leadsImported++;
    } catch (err) {
      summary.leadsSkipped++;
      logRowError(sheetName, r, err instanceof Error ? err.message : String(err));
    }
  }
}

async function importCustomers(
  prisma: PrismaClient,
  workbook: ExcelJS.Workbook,
  salesPersonByName: Map<string, string>,
  areas: Set<string>,
  summary: Summary,
): Promise<void> {
  const sheetName = "Customers";
  const sheet = getSheetOrThrow(workbook, sheetName);
  const headerRow = findHeaderRow(sheet, "Join Date");
  const headerMap = buildHeaderMap(headerRow);

  for (let r = headerRow.number + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (isBlankRow(row)) continue;

    try {
      const name = requiredText(cell(row, headerMap, "Customer Name"));
      if (!name) throw new Error(`missing "Customer Name"`);

      const phoneRaw = cell(row, headerMap, "Phone");
      if (!isValidPhone(phoneRaw)) {
        throw new Error(`invalid phone format "${String(phoneRaw)}"`);
      }
      const phone = phoneRaw as string;

      const joinDate = parseDateOnly(cell(row, headerMap, "Join Date"));
      if (!joinDate) {
        throw new Error(
          `invalid/missing "Join Date" value "${String(cell(row, headerMap, "Join Date"))}"`,
        );
      }

      const connectionTypeRaw = cell(row, headerMap, "Connection Type");
      const connectionType = mapConnectionType(connectionTypeRaw);
      if (!connectionType) {
        throw new Error(
          `unmapped Connection Type value "${String(connectionTypeRaw)}"`,
        );
      }

      const connStatusRaw = cell(row, headerMap, "Connection Status");
      const connStatus = mapConnectionStatus(connStatusRaw);
      if (!connStatus) {
        throw new Error(
          `unmapped Connection Status value "${String(connStatusRaw)}"`,
        );
      }

      const bill = parseMoneyTk(cell(row, headerMap, "Monthly Bill (Tk)"));
      if (bill === undefined) {
        throw new Error(
          `invalid "Monthly Bill (Tk)" value "${String(cell(row, headerMap, "Monthly Bill (Tk)"))}"`,
        );
      }

      const area = optionalText(cell(row, headerMap, "Area"));
      if (area) areas.add(area);

      const salesPersonName = optionalText(cell(row, headerMap, "Sales Person"));
      let salesPersonId: string | undefined;
      if (salesPersonName) {
        salesPersonId = salesPersonByName.get(salesPersonName);
        if (!salesPersonId) {
          console.error(
            `[${sheetName}] row ${r}: unknown Sales Person "${salesPersonName}" — importing customer without a linked sales person`,
          );
        }
      }

      // Customer.phone isn't unique in the schema, so a naive `create`
      // would duplicate rows on re-run. Guard re-runs by treating an
      // existing customer with the same phone + joinDate as "already
      // imported" and skipping rather than duplicating.
      const existing = await prisma.customer.findFirst({
        where: { phone, joinDate },
      });
      if (existing) {
        throw new Error(
          `customer with phone "${phone}" and joinDate "${joinDate.toISOString().slice(0, 10)}" already exists (id ${existing.id}), skipping duplicate`,
        );
      }

      await prisma.customer.create({
        data: {
          name,
          phone,
          area: area ?? null,
          package: optionalText(cell(row, headerMap, "Package")) ?? null,
          connectionType,
          bill,
          salesPersonId: salesPersonId ?? null,
          joinDate,
          connStatus,
          notes: optionalText(cell(row, headerMap, "Notes")) ?? null,
        },
      });

      summary.customersImported++;
    } catch (err) {
      summary.customersSkipped++;
      logRowError(sheetName, r, err instanceof Error ? err.message : String(err));
    }
  }
}

async function seedAreas(
  prisma: PrismaClient,
  areas: Set<string>,
  summary: Summary,
): Promise<void> {
  for (const name of areas) {
    await prisma.area.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    summary.areasSeeded++;
  }
}

async function main() {
  const filePath = process.argv[2] ?? DEFAULT_XLSX_PATH;
  const resolvedPath = path.resolve(process.cwd(), filePath);

  console.log(`Reading workbook: ${resolvedPath}`);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(resolvedPath);

  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter });

  const summary: Summary = {
    salesPersonsImported: 0,
    salesPersonsSkipped: 0,
    leadsImported: 0,
    leadsSkipped: 0,
    customersImported: 0,
    customersSkipped: 0,
    areasSeeded: 0,
  };
  const areas = new Set<string>();
  const currentMonth = new Date().toISOString().slice(0, 7); // "YYYY-MM"

  try {
    console.log(`Importing Sales Team (target month ${currentMonth})...`);
    const salesPersonByName = await importSalesTeam(
      prisma,
      workbook,
      currentMonth,
      summary,
    );

    console.log("Importing Leads...");
    await importLeads(prisma, workbook, salesPersonByName, areas, summary);

    console.log("Importing Customers...");
    await importCustomers(prisma, workbook, salesPersonByName, areas, summary);

    console.log(`Seeding ${areas.size} distinct Area value(s)...`);
    await seedAreas(prisma, areas, summary);
  } finally {
    await prisma.$disconnect();
  }

  console.log("\n=== Import summary ===");
  console.log(
    `Sales Persons: ${summary.salesPersonsImported} imported, ${summary.salesPersonsSkipped} skipped`,
  );
  console.log(
    `Leads:         ${summary.leadsImported} imported, ${summary.leadsSkipped} skipped`,
  );
  console.log(
    `Customers:     ${summary.customersImported} imported, ${summary.customersSkipped} skipped`,
  );
  console.log(`Areas:         ${summary.areasSeeded} seeded`);

  const totalSkipped =
    summary.salesPersonsSkipped + summary.leadsSkipped + summary.customersSkipped;
  if (totalSkipped > 0) {
    console.error(
      `\n${totalSkipped} row(s) were skipped due to errors — see stderr output above for details.`,
    );
  }
}

main()
  .catch((err) => {
    console.error("Fatal error running seed-from-excel:", err);
    process.exitCode = 1;
  });
