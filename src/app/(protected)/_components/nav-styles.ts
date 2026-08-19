/**
 * Shared class strings for the dark sidebar (Task 13) — ports of the
 * prototype's `.nav-item`, `.nav-item.active`, `.nav-count` and
 * `.sidebar-footer .nav-item` rules (`reference/inspire-broadband-crm.html`,
 * ~line 80). Kept in their own module so `app-sidebar.tsx` and
 * `data-tools.tsx` (two separate Client Components that both render rows
 * into the same sidebar) cannot drift apart.
 *
 * The greys are literal rather than tokens on purpose: `--ink` is the only
 * dark surface in the design, and the prototype specified its on-dark text
 * colours (#C6CBE0 / #9AA3C0 / #EDEFF6) inline for exactly this one
 * component. Promoting them to global theme tokens would imply they are
 * reusable app-wide, which they are not.
 */
export const navItemClass =
  "flex w-full items-center gap-2.5 rounded-[9px] px-3 py-2.5 text-sm font-medium text-[#C6CBE0] transition-colors hover:bg-white/[0.06] hover:text-white [&_svg]:size-[17px] [&_svg]:shrink-0 [&_svg]:opacity-85";

export const navItemActiveClass = "bg-signal text-white hover:bg-signal [&_svg]:opacity-100";

export const navCountClass =
  "ml-auto rounded-full bg-white/[0.14] px-1.5 py-px font-display text-xs font-semibold";

export const navCountActiveClass = "bg-white/[0.28]";

export const navFooterItemClass =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-[9px] px-3 py-2 text-xs font-medium text-[#9AA3C0] transition-colors hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0";
