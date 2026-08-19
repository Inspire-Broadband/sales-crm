import { Button } from "@/components/ui/button";
import { LogoutIcon } from "@/components/ui/icons";
import { logoutAction } from "./logout-action";

/**
 * Port of the prototype's `.topbar` (`reference/inspire-broadband-crm.html`,
 * ~line 1141): who am I, what role am I acting as, and log out.
 *
 * `scopeName` is the linked Sales person for a scoped user — the prototype
 * appends "…-এর ডেটা" to the role line so a Sales Agent can always see, on
 * every page, that what they are looking at is filtered to their own rows
 * rather than the whole company's.
 *
 * A Server Component: it only needs the values the layout already loaded,
 * and the single interactive control is a `<form>` around a Server Action.
 */
export function Topbar({
  name,
  roleName,
  scopeName,
}: {
  name: string;
  roleName: string;
  scopeName: string | null;
}) {
  const initial = (name.trim()[0] ?? "?").toUpperCase();

  return (
    <header className="flex items-center justify-end gap-3 border-b border-line bg-card px-6 py-2.5">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink font-display text-xs font-bold text-white">
          {initial}
        </span>
        <span className="leading-tight">
          <span className="block text-xs font-semibold text-ink">{name}</span>
          <span className="block text-xs text-muted">
            {roleName}
            {scopeName ? ` · ${scopeName}-এর ডেটা` : ""}
          </span>
        </span>
      </div>
      <form action={logoutAction}>
        <Button type="submit" variant="secondary" size="sm">
          <LogoutIcon />
          Logout
        </Button>
      </form>
    </header>
  );
}
