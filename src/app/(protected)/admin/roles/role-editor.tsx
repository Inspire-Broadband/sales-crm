"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Feature } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { CheckIcon, PlusIcon } from "@/components/ui/icons";
import { Callout } from "@/components/ui/layout";
import { Modal, ModalCancelButton } from "@/components/ui/modal";
import { inputClass } from "@/components/ui/field";
import {
  FEATURE_LABELS,
  PERMISSION_ACTIONS,
  PERMISSION_ACTION_LABELS,
} from "@/lib/roles/constants";
import type { PermissionFlags, RoleWithPermissions } from "@/lib/roles/queries";
import { createRole, deleteRole, saveRolePermissions } from "./actions";

type Draft = Record<string, RoleWithPermissions>;

function cloneRoles(roles: RoleWithPermissions[]): Draft {
  return Object.fromEntries(roles.map((role) => [role.id, structuredClone(role)]));
}

/** Order-independent identity for a set of roles — sorted ids, joined. Used to detect "a role was added/removed" without reacting to a permission-value-only change. */
function roleIdsKey(roles: RoleWithPermissions[]): string {
  return roles
    .map((role) => role.id)
    .sort()
    .join(",");
}

/**
 * Interactive Role Management grid — deliberately holds every role's
 * permission edits in local React state (`draft`) rather than calling the
 * server on every checkbox click, and only calls `saveRolePermissions` for
 * the roles that actually changed when "Save" is clicked. This is the
 * "changes are not persisted until Save is clicked" rule from the brief,
 * mirroring the prototype's global `roleDraft` object
 * (`reference/inspire-broadband-crm.html`, ~line 964) which is deep-cloned
 * from `state.roles` on first touch and only committed back on Save.
 */
export function RoleEditor({
  initialRoles,
  canWrite,
  canDelete,
}: {
  initialRoles: RoleWithPermissions[];
  canWrite: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [baseline, setBaseline] = useState<RoleWithPermissions[]>(initialRoles);
  const [draft, setDraft] = useState<Draft>(() => cloneRoles(initialRoles));
  const [selectedRoleId, setSelectedRoleId] = useState<string | undefined>(initialRoles[0]?.id);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isAddingRole, setIsAddingRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const lastRoleIdsRef = useRef(roleIdsKey(initialRoles));

  /**
   * Resyncs `baseline`/`draft`/`selectedRoleId` from the server's latest
   * role list — but ONLY when the *set* of role ids actually changed (a
   * role was created or deleted), not on every `initialRoles` prop change.
   *
   * Without this, `useState(initialRoles)` above only seeds state on first
   * mount: after `createRole`/`deleteRole` call `router.refresh()`, Next
   * re-runs `page.tsx` and passes fresh `initialRoles` down, but a client
   * component that's already mounted does NOT reset its `useState`
   * initializers from new props — so a newly created role stayed invisible
   * in the tab strip until a hard reload, and a deleted role's tab (and
   * its now-dangling `roleId`) stuck around, so clicking Save against it
   * hit a 500 from `updateRolePermissions`'s FK violation. Deliberately
   * gated on the id *set* (not deep-equality on the whole `initialRoles`
   * array) so a `revalidatePath("/admin/roles")` from this same tab's own
   * `saveRolePermissions` call — or, in principle, another admin editing a
   * *different* role's permissions elsewhere — doesn't clobber this tab's
   * in-progress unsaved checkbox edits on roles that still exist.
   */
  useEffect(() => {
    const nextKey = roleIdsKey(initialRoles);
    if (nextKey === lastRoleIdsRef.current) return;
    lastRoleIdsRef.current = nextKey;

    setBaseline(initialRoles);
    setDraft(cloneRoles(initialRoles));
    setSelectedRoleId((prev) => {
      const nextIds = new Set(initialRoles.map((role) => role.id));
      return prev && nextIds.has(prev) ? prev : initialRoles[0]?.id;
    });
  }, [initialRoles]);

  const roleList = useMemo(() => baseline.map((role) => draft[role.id] ?? role), [baseline, draft]);

  const selectedRole = roleList.find((role) => role.id === selectedRoleId) ?? roleList[0];

  const dirty = useMemo(() => {
    const baselineById = new Map(baseline.map((role) => [role.id, role]));
    return roleList.some(
      (role) => JSON.stringify(role) !== JSON.stringify(baselineById.get(role.id)),
    );
  }, [roleList, baseline]);

  function togglePermission(feature: Feature, action: keyof PermissionFlags) {
    if (!selectedRole || !canWrite) return;
    setError(null);
    setDraft((prev) => {
      const current = prev[selectedRole.id] ?? selectedRole;
      const nextPermissions = current.permissions.map((row) =>
        row.feature === feature ? { ...row, [action]: !row[action] } : row,
      );
      return { ...prev, [selectedRole.id]: { ...current, permissions: nextPermissions } };
    });
  }

  function discardChanges() {
    setDraft(cloneRoles(baseline));
    setError(null);
  }

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const baselineById = new Map(baseline.map((role) => [role.id, role]));
      const changedRoles = roleList.filter(
        (role) => JSON.stringify(role) !== JSON.stringify(baselineById.get(role.id)),
      );

      for (const role of changedRoles) {
        const result = await saveRolePermissions(role.id, role.permissions);
        if (!result.ok) {
          setError(result.error ?? "Save করা যায়নি।");
          return;
        }
      }

      setBaseline(roleList);
      setDraft(cloneRoles(roleList));
    });
  }

  /**
   * Deliberately an inline text field (`isAddingRole`/`newRoleName` state
   * below), not `window.prompt("নতুন Role-এর নাম দিন:")` — `prompt()` isn't
   * just unpolished here, it's outright unavailable in some embedding
   * contexts (confirmed against this app's own automated browser-preview
   * tooling while building this feature: `window.confirm` resolves fine,
   * but `window.prompt` throws `"prompt() is not supported."` — the same
   * restriction real browsers apply to cross-origin iframes and various
   * managed/kiosk deployments), so relying on it for the sole way to name
   * a new Role would make the button unusable in those contexts with no
   * graceful fallback.
   */
  function submitNewRole() {
    const name = newRoleName.trim();
    if (!name) return;
    setError(null);
    startTransition(async () => {
      const result = await createRole(name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setIsAddingRole(false);
      setNewRoleName("");
      // Pre-select the new role's id now — the resync effect above will
      // keep it selected once `initialRoles` actually includes it (it
      // currently doesn't exist in `roleList` yet, so `selectedRole`
      // transiently falls back to `roleList[0]` until router.refresh()
      // below lands new props).
      setSelectedRoleId(result.role.id);
      router.refresh();
    });
  }

  function handleDeleteRole(roleId: string) {
    setPendingDelete(null);
    setError(null);
    startTransition(async () => {
      const result = await deleteRole(roleId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (selectedRoleId === roleId) {
        setSelectedRoleId(undefined);
      }
      router.refresh();
    });
  }

  if (!selectedRole) {
    return <p className="text-sm text-muted">কোনো Role পাওয়া যায়নি।</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Role selector strip — the prototype's `.role-tab` pills. */}
        <div className="flex flex-wrap items-center gap-2">
          {roleList.map((role) => {
            const selected = role.id === selectedRole.id;
            return (
              <span
                key={role.id}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border text-sm font-semibold transition-colors",
                  selected
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-card text-ink-soft hover:bg-paper",
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  aria-pressed={selected}
                  className="cursor-pointer rounded-full px-4 py-1.5"
                >
                  {role.name}
                </button>
                {canDelete && roleList.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`"${role.name}" Role মুছুন`}
                    onClick={() => setPendingDelete({ id: role.id, name: role.name })}
                    className="cursor-pointer pr-3 font-bold opacity-70 transition-opacity hover:opacity-100"
                  >
                    ×
                  </button>
                ) : null}
              </span>
            );
          })}

          {canWrite ? (
            isAddingRole ? (
              <span className="flex items-center gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={newRoleName}
                  onChange={(event) => setNewRoleName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      submitNewRole();
                    } else if (event.key === "Escape") {
                      setIsAddingRole(false);
                      setNewRoleName("");
                    }
                  }}
                  placeholder="Role-এর নাম"
                  aria-label="নতুন Role-এর নাম"
                  className={cn(inputClass, "w-40 rounded-full")}
                />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={submitNewRole}
                  disabled={!newRoleName.trim() || isPending}
                >
                  যোগ করুন
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setIsAddingRole(false);
                    setNewRoleName("");
                  }}
                >
                  বাতিল
                </Button>
              </span>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsAddingRole(true)}
                className="rounded-full border-dashed"
              >
                <PlusIcon />
                নতুন Role
              </Button>
            )
          ) : null}
        </div>

        {canWrite ? (
          <div className="flex items-center gap-2">
            {dirty ? (
              <span className="text-xs font-semibold text-ink-soft">Unsaved পরিবর্তন আছে</span>
            ) : null}
            <Button variant="secondary" onClick={discardChanges} disabled={!dirty || isPending}>
              বাতিল
            </Button>
            <Button variant="primary" onClick={handleSave} disabled={!dirty || isPending}>
              {isPending ? "..." : "Save"}
            </Button>
          </div>
        ) : null}
      </div>

      {error ? (
        <Callout tone="error" role="alert">
          {error}
        </Callout>
      ) : null}

      {/* Legend — the prototype's `.perm-legend`. */}
      <div className="flex flex-wrap gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[3px] border border-signal bg-signal-tint" />
          অনুমতি আছে
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block size-2.5 rounded-[3px] border border-coral bg-coral-tint" />
          Delete অনুমতি
        </span>
      </div>

      <div className="overflow-x-auto rounded border border-line bg-card">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-[#F7F5EE]">
              <th
                scope="col"
                className="w-[38%] px-4 py-3 text-xs font-semibold uppercase tracking-[0.03em] text-muted"
              >
                Feature
              </th>
              {PERMISSION_ACTIONS.map((action) => (
                <th
                  key={action}
                  scope="col"
                  className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-[0.03em] text-muted"
                >
                  {PERMISSION_ACTION_LABELS[action]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {selectedRole.permissions.map((row) => (
              <tr key={row.feature} className="border-b border-line last:border-0">
                <td className="px-4 py-2.5 font-semibold text-ink">
                  {FEATURE_LABELS[row.feature]}
                </td>
                {PERMISSION_ACTIONS.map((action) => {
                  const on = row[action];
                  return (
                    <td key={action} className="px-4 py-2.5 text-center">
                      {/*
                        The prototype's `.perm-pill` toggle. A real
                        `<button role="switch">` rather than a checkbox so
                        the on/off state, the tone (Delete gets coral) and
                        the disabled read-only mode are all expressible;
                        `aria-checked` keeps it announced correctly.
                      */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        disabled={!canWrite}
                        onClick={() => togglePermission(row.feature, action)}
                        aria-label={`${FEATURE_LABELS[row.feature]} — ${PERMISSION_ACTION_LABELS[action]}`}
                        className={cn(
                          "inline-flex size-7 items-center justify-center rounded-lg border transition-colors [&_svg]:size-3.5",
                          canWrite ? "cursor-pointer" : "cursor-default",
                          on
                            ? action === "delete"
                              ? "border-coral bg-coral-tint text-coral"
                              : "border-signal bg-signal-tint text-signal-dark"
                            : "border-line bg-card text-transparent",
                          canWrite && !on && "hover:border-signal",
                        )}
                      >
                        <CheckIcon />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Role মুছে ফেলবেন?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" Role-টি মুছে গেলে এই Role-এর User-রা আর লগইন করতে পারবেন না।`
            : undefined
        }
        footer={
          <>
            <ModalCancelButton />
            <Button
              variant="danger"
              disabled={isPending}
              onClick={() => pendingDelete && handleDeleteRole(pendingDelete.id)}
            >
              মুছে ফেলুন
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">এই কাজটি আর ফেরানো যাবে না।</p>
      </Modal>
    </div>
  );
}
