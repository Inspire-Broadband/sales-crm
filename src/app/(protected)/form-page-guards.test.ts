import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every create/edit *form* page under `(protected)` must guard on the
 * `write` action, not `view`.
 *
 * Task 13's review caught six pages doing the latter. The consequence isn't
 * a security hole — the Server Actions behind these forms enforce `write`
 * correctly either way — but a user whose role can read and not write got a
 * fully rendered, fully enabled form and only found out at submit, after
 * filling it in. The list pages already hide the entry-point buttons for
 * those users; this closes the typed-URL path to the same forms.
 *
 * Asserted against the source text rather than by rendering, because these
 * are Server Components that need a live session and database — there is no
 * page-render harness in this repo, and the property worth protecting
 * ("nobody quietly re-introduces an enabled-but-blocked form") is a static
 * one. If a page legitimately restructures its guard, update this list.
 */
const PROTECTED_ROOT = path.join(import.meta.dirname);

function findFormPages(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findFormPages(full, found);
    } else if (entry.name === "page.tsx") {
      const parent = path.basename(dir);
      const grandparent = path.basename(path.dirname(dir));
      // `.../new/page.tsx` or `.../[id]/edit/page.tsx`
      if (parent === "new" || (parent === "edit" && grandparent.startsWith("["))) {
        found.push(full);
      }
    }
  }
  return found;
}

const formPages = findFormPages(PROTECTED_ROOT);

describe("create/edit form pages", () => {
  it("finds every form page (guards against the glob silently matching nothing)", () => {
    const relative = formPages.map((p) => path.relative(PROTECTED_ROOT, p)).sort();
    expect(relative).toEqual([
      "admin/users/[id]/edit/page.tsx",
      "admin/users/new/page.tsx",
      "customers/[id]/edit/page.tsx",
      "customers/new/page.tsx",
      "leads/[id]/edit/page.tsx",
      "leads/new/page.tsx",
      "team/[id]/edit/page.tsx",
      "team/new/page.tsx",
    ]);
  });

  it.each(formPages.map((p) => [path.relative(PROTECTED_ROOT, p), p] as const))(
    "%s guards on write, not view",
    (_label, file) => {
      const source = readFileSync(file, "utf8");
      const guards = [...source.matchAll(/requirePermissionOrRedirect\([^)]*?"(\w+)"\)/g)].map(
        (match) => match[1],
      );

      expect(guards.length).toBeGreaterThan(0);
      expect(guards).not.toContain("view");
      expect(guards).toContain("write");
    },
  );
});
