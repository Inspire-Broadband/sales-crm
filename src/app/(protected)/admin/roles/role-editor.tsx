"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Feature } from "@/generated/prisma/enums";
import { FEATURE_LABELS, PERMISSION_ACTIONS, PERMISSION_ACTION_LABELS } from "@/lib/roles/constants";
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
export function RoleEditor({ initialRoles }: { initialRoles: RoleWithPermissions[] }) {
  const router = useRouter();
  const [baseline, setBaseline] = useState<RoleWithPermissions[]>(initialRoles);
  const [draft, setDraft] = useState<Draft>(() => cloneRoles(initialRoles));
  const [selectedRoleId, setSelectedRoleId] = useState<string | undefined>(initialRoles[0]?.id);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isAddingRole, setIsAddingRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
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

  const roleList = useMemo(
    () => baseline.map((role) => draft[role.id] ?? role),
    [baseline, draft],
  );

  const selectedRole = roleList.find((role) => role.id === selectedRoleId) ?? roleList[0];

  const dirty = useMemo(() => {
    const baselineById = new Map(baseline.map((role) => [role.id, role]));
    return roleList.some(
      (role) => JSON.stringify(role) !== JSON.stringify(baselineById.get(role.id)),
    );
  }, [roleList, baseline]);

  function togglePermission(feature: Feature, action: keyof PermissionFlags) {
    if (!selectedRole) return;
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

  function handleDeleteRole(roleId: string, name: string) {
    if (!window.confirm(`"${name}" Role-টি মুছে ফেলতে চান?`)) return;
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
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {roleList.map((role) => (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedRoleId(role.id)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                role.id === selectedRole.id
                  ? "border-ink bg-ink text-white"
                  : "border-line bg-paper text-ink hover:bg-paper/70"
              }`}
            >
              {role.name}
              {roleList.length > 1 ? (
                <span
                  role="button"
                  aria-label={`"${role.name}" মুছুন`}
                  onClick={(event) => {
                    event.stopPropagation();
                    handleDeleteRole(role.id, role.name);
                  }}
                  className="font-bold opacity-70 hover:opacity-100"
                >
                  ×
                </span>
              ) : null}
            </button>
          ))}
          {isAddingRole ? (
            <div className="flex items-center gap-1.5">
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
                className="rounded-full border border-line bg-paper px-3 py-1.5 text-sm text-ink outline-none focus:border-signal"
              />
              <button
                type="button"
                onClick={submitNewRole}
                disabled={!newRoleName.trim() || isPending}
                className="rounded-full bg-signal px-3 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                যোগ করুন
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAddingRole(false);
                  setNewRoleName("");
                }}
                className="rounded-full border border-line px-3 py-1.5 text-sm text-ink"
              >
                বাতিল
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAddingRole(true)}
              className="rounded-full border border-dashed border-line px-3 py-1.5 text-sm font-medium text-ink hover:bg-paper/70"
            >
              + নতুন Role
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {dirty ? (
            <span className="text-xs font-semibold text-amber">Unsaved পরিবর্তন আছে</span>
          ) : null}
          <button
            type="button"
            onClick={discardChanges}
            disabled={!dirty || isPending}
            className="rounded border border-line px-4 py-2 text-sm font-medium text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty || isPending}
            className="rounded bg-signal px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "..." : "Save"}
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded bg-coral-tint px-3 py-2 text-sm text-coral">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded border border-line bg-card">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-3 font-medium">Feature</th>
              {PERMISSION_ACTIONS.map((action) => (
                <th key={action} className="px-4 py-3 text-center font-medium">
                  {PERMISSION_ACTION_LABELS[action]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {selectedRole.permissions.map((row) => (
              <tr key={row.feature} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-medium text-ink">{FEATURE_LABELS[row.feature]}</td>
                {PERMISSION_ACTIONS.map((action) => (
                  <td key={action} className="px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={row[action]}
                      onChange={() => togglePermission(row.feature, action)}
                      aria-label={`${FEATURE_LABELS[row.feature]} — ${PERMISSION_ACTION_LABELS[action]}`}
                      className="h-4 w-4"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
