import Link from "next/link";
import { redirect } from "next/navigation";
import { Feature } from "@/generated/prisma/enums";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, type DataTableRow } from "@/components/ui/data-table";
import { PlusIcon } from "@/components/ui/icons";
import { PageHeader, PageShell } from "@/components/ui/layout";
import { ConnectionStatusBadge } from "@/components/ui/status-badge";
import { CONNECTION_STATUS_ORDER } from "@/lib/customers/constants";
import { listScopedCustomers } from "@/lib/customers/queries";
import { formatDate, formatMoney, toDateInputValue } from "@/lib/format";
import { hasPermission, requirePermissionOrRedirect } from "@/lib/permissions";
import { getCurrentUserContext } from "@/lib/scope";
import { DeleteCustomerButton } from "./delete-customer-button";

export default async function CustomersPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  requirePermissionOrRedirect(ctx, Feature.CUSTOMERS, "view");

  const canWrite = hasPermission(ctx, Feature.CUSTOMERS, "write");
  const canDelete = hasPermission(ctx, Feature.CUSTOMERS, "delete");

  const customers = await listScopedCustomers(ctx);

  const columns = [
    { id: "customer", header: "Customer" },
    { id: "area", header: "Area / Package" },
    { id: "bill", header: "Monthly bill", align: "right" as const },
    { id: "salesPerson", header: "Sales person" },
    { id: "joinDate", header: "Join date" },
    { id: "status", header: "Status" },
    ...(canWrite || canDelete
      ? [{ id: "actions", header: "", sortable: false, align: "right" as const }]
      : []),
  ];

  const rows: DataTableRow[] = customers.map((customer) => ({
    id: customer.id,
    searchText: [
      customer.name,
      customer.phone,
      customer.area,
      customer.package,
      customer.salesPerson?.name,
    ]
      .filter(Boolean)
      .join(" "),
    sortValues: [
      customer.name,
      customer.area ?? "",
      customer.bill,
      customer.salesPerson?.name ?? "",
      toDateInputValue(customer.joinDate),
      CONNECTION_STATUS_ORDER.indexOf(customer.connStatus),
      "",
    ],
    cells: [
      <div key="c">
        <div className="font-semibold text-ink">{customer.name}</div>
        <div className="text-xs text-muted">{customer.phone}</div>
      </div>,
      <div key="a">
        <div className="text-ink">{customer.area || "—"}</div>
        <div className="text-xs text-muted">{customer.package || ""}</div>
      </div>,
      <span key="b" className="font-display font-semibold text-ink">
        {formatMoney(customer.bill)}
      </span>,
      <span key="sp" className="text-ink">
        {customer.salesPerson?.name ?? "—"}
      </span>,
      <span key="j" className="text-xs text-muted">
        {formatDate(customer.joinDate)}
      </span>,
      <ConnectionStatusBadge key="st" status={customer.connStatus} />,
      ...(canWrite || canDelete
        ? [
            <div key="act" className="flex items-center justify-end gap-1">
              {canWrite ? (
                <Link
                  href={`/customers/${customer.id}/edit`}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-signal-dark transition-colors hover:bg-signal-tint"
                >
                  Edit
                </Link>
              ) : null}
              {canDelete ? <DeleteCustomerButton id={customer.id} name={customer.name} /> : null}
            </div>,
          ]
        : []),
    ],
  }));

  return (
    <PageShell>
      <PageHeader
        title="Customers"
        description="স্থায়ী কাস্টমার লিস্ট — Won lead থেকে অটো যোগ হয়, চাইলে নিজেও যোগ করতে পারেন"
        actions={
          canWrite ? (
            <ButtonLink href="/customers/new" variant="primary">
              <PlusIcon />
              নতুন Customer
            </ButtonLink>
          ) : null
        }
      />

      <DataTable
        columns={columns}
        rows={rows}
        minWidth="900px"
        filterPlaceholder="নাম, নম্বর বা এলাকা দিয়ে ফিল্টার"
        emptyMessage="এখনও কোনো Customer নেই — একটি Lead-কে Won করলে সে এখানে চলে আসবে"
      />
    </PageShell>
  );
}
