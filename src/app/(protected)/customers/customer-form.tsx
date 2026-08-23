"use client";

import { useActionState } from "react";
import type { ConnectionStatus, ConnectionType } from "@/generated/prisma/enums";
import { CONNECTION_TYPE_LABELS, CONNECTION_TYPE_ORDER } from "@/lib/leads/constants";
import { CONNECTION_STATUS_LABELS, CONNECTION_STATUS_ORDER } from "@/lib/customers/constants";
import { toDateInputValue, todayAsDateInputValue } from "@/lib/format";
import { INITIAL_CUSTOMER_FORM_STATE, type CustomerFormState } from "./customer-form-state";
import { Button } from "@/components/ui/button";
import { fieldErrorClass, inputClass, labelClass } from "@/components/ui/field";
import { Callout } from "@/components/ui/layout";

export interface CustomerFormValues {
  id: string;
  name: string;
  phone: string;
  area: string | null;
  package: string | null;
  connectionType: ConnectionType;
  bill: number;
  salesPersonId: string | null;
  joinDate: Date;
  connStatus: ConnectionStatus;
  notes: string | null;
}

interface CustomerFormProps {
  customer?: CustomerFormValues;
  salesPeople: { id: string; name: string }[];
  /** `Package.name` rows (`@/lib/admin/areas/queries`), for the `package` field's `<datalist>` suggestions — same suggestion-only pattern as the Lead form's `package` field. */
  packages?: string[];
  action: (state: CustomerFormState, formData: FormData) => Promise<CustomerFormState>;
  submitLabel: string;
}

/**
 * Task 13: the input/label styling now comes from the shared design system
 * (`@/components/ui/field`) instead of a per-form copy of the same class
 * string — four forms had drifted into four near-identical definitions.
 * `fieldClass` stays local: it's just this form's row spacing.
 */
const fieldClass = "flex flex-col gap-1.5";

export function CustomerForm({
  customer,
  salesPeople,
  packages = [],
  action,
  submitLabel,
}: CustomerFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_CUSTOMER_FORM_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className={fieldClass}>
        <label className={labelClass} htmlFor="name">
          Customer name
        </label>
        <input
          id="name"
          name="name"
          defaultValue={customer?.name ?? ""}
          placeholder="যেমন: Rahim Uddin"
          required
          className={inputClass}
        />
        {state.fieldErrors.name ? (
          <p className={fieldErrorClass}>{state.fieldErrors.name}</p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="phone">
            Phone
          </label>
          <input
            id="phone"
            name="phone"
            defaultValue={customer?.phone ?? ""}
            placeholder="017XXXXXXXX"
            maxLength={11}
            inputMode="numeric"
            required
            className={inputClass}
          />
          {state.fieldErrors.phone ? (
            <p className={fieldErrorClass}>{state.fieldErrors.phone}</p>
          ) : null}
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="area">
            Area
          </label>
          <input
            id="area"
            name="area"
            defaultValue={customer?.area ?? ""}
            placeholder="যেমন: Mirpur"
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="package">
            Package
          </label>
          <input
            id="package"
            name="package"
            defaultValue={customer?.package ?? ""}
            placeholder="যেমন: 20 Mbps"
            list="package-list"
            autoComplete="off"
            className={inputClass}
          />
          <datalist id="package-list">
            {packages.map((pkg) => (
              <option key={pkg} value={pkg} />
            ))}
          </datalist>
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="bill">
            Monthly bill (Tk)
          </label>
          <input
            id="bill"
            name="bill"
            type="number"
            min={0}
            step={1}
            defaultValue={customer?.bill ?? ""}
            placeholder="800"
            className={inputClass}
          />
          {state.fieldErrors.bill ? (
            <p className={fieldErrorClass}>{state.fieldErrors.bill}</p>
          ) : null}
        </div>
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="connectionType">
          Connection Type
        </label>
        <select
          id="connectionType"
          name="connectionType"
          defaultValue={customer?.connectionType ?? CONNECTION_TYPE_ORDER[0]}
          className={inputClass}
        >
          {CONNECTION_TYPE_ORDER.map((value) => (
            <option key={value} value={value}>
              {CONNECTION_TYPE_LABELS[value]}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="salesPersonId">
            Sales person
          </label>
          <select
            id="salesPersonId"
            name="salesPersonId"
            defaultValue={customer?.salesPersonId ?? ""}
            className={inputClass}
          >
            <option value="">— বাছাই করুন —</option>
            {salesPeople.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.name}
              </option>
            ))}
          </select>
        </div>
        <div className={fieldClass}>
          <label className={labelClass} htmlFor="connStatus">
            Connection status
          </label>
          <select
            id="connStatus"
            name="connStatus"
            defaultValue={customer?.connStatus ?? CONNECTION_STATUS_ORDER[0]}
            className={inputClass}
          >
            {CONNECTION_STATUS_ORDER.map((value) => (
              <option key={value} value={value}>
                {CONNECTION_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="joinDate">
          Join date
        </label>
        <input
          id="joinDate"
          name="joinDate"
          type="date"
          defaultValue={customer ? toDateInputValue(customer.joinDate) : todayAsDateInputValue()}
          required
          className={inputClass}
        />
        {state.fieldErrors.joinDate ? (
          <p className={fieldErrorClass}>{state.fieldErrors.joinDate}</p>
        ) : null}
      </div>

      <div className={fieldClass}>
        <label className={labelClass} htmlFor="notes">
          Notes
        </label>
        <input
          id="notes"
          name="notes"
          defaultValue={customer?.notes ?? ""}
          placeholder="ঐচ্ছিক"
          className={inputClass}
        />
      </div>

      {state.error ? (
        <Callout tone="error" role="alert">
          {state.error}
        </Callout>
      ) : null}

      <div className="mt-2 flex justify-end gap-3">
        <Button type="submit" variant="primary" disabled={isPending}>
          {isPending ? "..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
