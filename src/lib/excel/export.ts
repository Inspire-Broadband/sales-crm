import ExcelJS from "exceljs";
import type { ConnectionStatus, LeadSource, LeadStatus } from "@/generated/prisma/enums";
import { toDateInputValue } from "@/lib/format";
import { CONNECTION_STATUS_LABELS } from "@/lib/customers/constants";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS } from "@/lib/leads/constants";
import { prisma } from "@/lib/prisma";
import { computeSpMetrics, monthKeyUTC } from "@/lib/reporting/achievement";
import { getScopedWhere, type UserContext } from "@/lib/scope";
import { scopedSalesPersonWhere } from "@/lib/team/queries";

/**
 * Server-side port of the prototype's `exportToExcel()`
 * (`reference/inspire-broadband-crm.html`, ~line 2769): a 3-sheet workbook
 * — Lead Sheet, Customer Sheet, Sales Person — built with `exceljs`
 * (the prototype used SheetJS/`XLSX` in the browser; this app already
 * depends on `exceljs` for `scripts/seed-from-excel.ts`'s read side, so
 * that's reused here for the write side instead of adding a second Excel
 * library).
 *
 * Every query is scoped via `getScopedWhere(ctx)`/`scopedSalesPersonWhere(ctx)`
 * — a linked Sales Agent's export contains only their own rows, exactly
 * like every other scoped read in this app. Permission gating
 * (`Feature.EXPORT_IMPORT`, `'read'`) is the caller's job (the Route
 * Handler, `src/app/api/export/excel/route.ts`), not this module's —
 * matching the split established by `@/lib/reporting/reports.ts` and every
 * other `queries.ts` module, which take an already-authorized `ctx` and
 * don't re-check permissions themselves.
 */

const LEAD_SHEET_NAME = "Lead Sheet";
const CUSTOMER_SHEET_NAME = "Customer Sheet";
const SALES_PERSON_SHEET_NAME = "Sales Person";

// ---------------------------------------------------------------------------
// Pure row-shaping (no I/O) — the piece `export.test.ts` exercises directly.
// ---------------------------------------------------------------------------

/** The subset of a (scoped, included) `Lead` row this module needs. */
export interface LeadForExport {
  id: string;
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  source: LeadSource;
  salesPerson: { name: string } | null;
  status: LeadStatus;
  followUpDate: Date | null;
  value: number;
  entryDate: Date;
  notes: string | null;
  followUpHistory: { date: Date; setOn: Date; note: string | null }[];
}

/** The subset of a (scoped, included) `Customer` row this module needs. */
export interface CustomerForExport {
  id: string;
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  bill: number;
  salesPerson: { name: string } | null;
  joinDate: Date;
  connStatus: ConnectionStatus;
  notes: string | null;
}

/** One row of the Sales Person sheet's static (non-computed) columns. */
export interface SalesPersonForExport {
  id: string;
  name: string;
  phone: string | null;
}

export interface LeadSheetRow {
  "Lead ID": string;
  "Customer Name": string;
  Phone: string;
  Area: string;
  Package: string;
  "Lead Source": string;
  "Sales Person": string;
  Status: string;
  "Follow-up Date": string;
  "Probable Sale (Tk)": number;
  "Entry Date": string;
  Notes: string;
  "Follow-up History": string;
}

export interface CustomerSheetRow {
  "Customer ID": string;
  "Customer Name": string;
  Phone: string;
  Area: string;
  Package: string;
  "Monthly Bill (Tk)": number;
  "Sales Person": string;
  "Join Date": string;
  "Connection Status": string;
  Notes: string;
}

export interface SalesPersonSheetRow {
  "Sales Person ID": string;
  Name: string;
  Phone: string;
  "Target Month": string;
  "Monthly Target (Tk)": number;
  "Total Leads": number;
  Won: number;
  Lost: number;
  "Achieved (Tk)": number;
  "Achievement %": number;
}

/**
 * JSON-stringifies a Lead's follow-up history for the "Follow-up History"
 * column, mirroring the prototype's
 * `JSON.stringify(l.followUpHistory||[])` — each entry's `date`/`setOn`
 * as plain `"YYYY-MM-DD"` strings (matching the prototype's own
 * date-string storage), `note` included only when present (the prototype
 * doesn't always push one — see `saveLead()`'s initial push vs.
 * `saveReschedule()`'s).
 */
function followUpHistoryJson(events: LeadForExport["followUpHistory"]): string {
  const rows = events.map((event) => {
    const entry: { date: string; setOn: string; note?: string } = {
      date: toDateInputValue(event.date),
      setOn: toDateInputValue(event.setOn),
    };
    if (event.note) entry.note = event.note;
    return entry;
  });
  return JSON.stringify(rows);
}

/** Blank ("") for an unassigned Lead/Customer — matches the prototype writing `l.salesPerson`/`c.salesPerson` (an empty string for an unassigned record) straight into the sheet, no placeholder label. */
function salesPersonName(salesPerson: { name: string } | null): string {
  return salesPerson?.name ?? "";
}

export function leadToSheetRow(lead: LeadForExport): LeadSheetRow {
  return {
    "Lead ID": lead.id,
    "Customer Name": lead.name,
    Phone: lead.phone,
    Area: lead.area ?? "",
    Package: lead.package ?? "",
    "Lead Source": LEAD_SOURCE_LABELS[lead.source],
    "Sales Person": salesPersonName(lead.salesPerson),
    Status: LEAD_STATUS_LABELS[lead.status],
    "Follow-up Date": toDateInputValue(lead.followUpDate),
    "Probable Sale (Tk)": lead.value,
    "Entry Date": toDateInputValue(lead.entryDate),
    Notes: lead.notes ?? "",
    "Follow-up History": followUpHistoryJson(lead.followUpHistory),
  };
}

export function customerToSheetRow(customer: CustomerForExport): CustomerSheetRow {
  return {
    "Customer ID": customer.id,
    "Customer Name": customer.name,
    Phone: customer.phone,
    Area: customer.area ?? "",
    Package: customer.package ?? "",
    "Monthly Bill (Tk)": customer.bill,
    "Sales Person": salesPersonName(customer.salesPerson),
    "Join Date": toDateInputValue(customer.joinDate),
    "Connection Status": CONNECTION_STATUS_LABELS[customer.connStatus],
    Notes: customer.notes ?? "",
  };
}

/**
 * `computeSpMetrics`'s output (Task 8) reshaped into the Sales Person
 * sheet's last 5 columns — pure, so it's unit-testable without a database
 * (the DB-touching half is `computeSpMetrics` itself, already covered by
 * `achievement.test.ts`).
 */
export function salesPersonToSheetRow(
  salesPerson: SalesPersonForExport,
  month: string,
  metrics: { target: number; totalLeads: number; won: number; lost: number; achieved: number; achievementPct: number },
): SalesPersonSheetRow {
  return {
    "Sales Person ID": salesPerson.id,
    Name: salesPerson.name,
    Phone: salesPerson.phone ?? "",
    "Target Month": month,
    "Monthly Target (Tk)": metrics.target,
    "Total Leads": metrics.totalLeads,
    Won: metrics.won,
    Lost: metrics.lost,
    "Achieved (Tk)": metrics.achieved,
    "Achievement %": metrics.achievementPct,
  };
}

// ---------------------------------------------------------------------------
// Sheet-building (exceljs) — pure given already-shaped rows.
// ---------------------------------------------------------------------------

function addSheet<Row extends object>(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: (keyof Row & string)[],
  rows: Row[],
): void {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns.map((key) => ({ header: key, key }));
  for (const row of rows) {
    sheet.addRow(row as unknown as Record<string, unknown>);
  }
}

// ---------------------------------------------------------------------------
// Orchestration (I/O) — queries `prisma` directly, scoped by `ctx`, matching
// every other `queries.ts`/`reports.ts` module in this app (no DI seam —
// see e.g. `@/lib/reporting/reports.ts`).
// ---------------------------------------------------------------------------

export interface BuildExcelWorkbookOptions {
  /**
   * The "as of" instant used to pick the Sales Person sheet's `Target
   * Month`. Defaults to *now* — this is a server-side export with no
   * UI month-picker context (unlike the prototype's `teamMonth`, which
   * followed whatever month was selected in the Team tab at export time),
   * so it deliberately defaults to the current calendar month
   * (UTC, matching `@/lib/reporting/achievement`'s month-key convention)
   * rather than trying to infer a "selected" month that doesn't exist on
   * the server. Exposed as an option purely so tests can pin it.
   */
  now?: Date;
}

const LEAD_SHEET_COLUMNS: (keyof LeadSheetRow)[] = [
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
];

const CUSTOMER_SHEET_COLUMNS: (keyof CustomerSheetRow)[] = [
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
];

const SALES_PERSON_SHEET_COLUMNS: (keyof SalesPersonSheetRow)[] = [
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
];

/**
 * Builds the full 3-sheet export workbook for `ctx`'s scope. Fetches
 * Leads/Customers/SalesPeople straight from `prisma`, shapes them via the
 * pure `*ToSheetRow` helpers above, and reuses `computeSpMetrics`
 * (`@/lib/reporting/achievement`, Task 8) for the Sales Person sheet's
 * Total Leads/Won/Lost/Achieved/Achievement % columns — the exact same
 * function the Team page (Task 8) and Reporting page (Task 11) use, so
 * these numbers can never drift from what the UI shows for the same
 * period.
 */
export async function buildExcelWorkbook(
  ctx: UserContext,
  options: BuildExcelWorkbookOptions = {},
): Promise<ExcelJS.Workbook> {
  const month = monthKeyUTC(options.now ?? new Date());

  const [leads, customers, salesPeople] = await Promise.all([
    prisma.lead.findMany({
      where: getScopedWhere(ctx),
      include: {
        salesPerson: { select: { name: true } },
        followUpHistory: { orderBy: { date: "asc" } },
      },
      orderBy: { entryDate: "desc" },
    }),
    prisma.customer.findMany({
      where: getScopedWhere(ctx),
      include: { salesPerson: { select: { name: true } } },
      orderBy: { joinDate: "desc" },
    }),
    prisma.salesPerson.findMany({
      where: scopedSalesPersonWhere(ctx),
      orderBy: { name: "asc" },
    }),
  ]);

  const salesPersonRows = await Promise.all(
    salesPeople.map(async (sp) => {
      const metrics = await computeSpMetrics(prisma, sp.id, month);
      return salesPersonToSheetRow(sp, month, metrics);
    }),
  );

  const workbook = new ExcelJS.Workbook();
  addSheet(workbook, LEAD_SHEET_NAME, LEAD_SHEET_COLUMNS, leads.map(leadToSheetRow));
  addSheet(workbook, CUSTOMER_SHEET_NAME, CUSTOMER_SHEET_COLUMNS, customers.map(customerToSheetRow));
  addSheet(workbook, SALES_PERSON_SHEET_NAME, SALES_PERSON_SHEET_COLUMNS, salesPersonRows);

  return workbook;
}
