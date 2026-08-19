"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/components/ui/cn";
import {
  AdminIcon,
  ChevronRightIcon,
  CustomersIcon,
  DashboardIcon,
  FollowUpIcon,
  LeadsIcon,
  ReportIcon,
  SearchIcon,
  TeamIcon,
} from "@/components/ui/icons";
import { DataTools } from "./data-tools";
import type { NavIconId, NavModel } from "./nav-model";
import { navCountActiveClass, navCountClass, navItemActiveClass, navItemClass } from "./nav-styles";

/**
 * The app's navigation shell (Task 13) — port of the prototype's
 * `renderSidebar()` (`reference/inspire-broadband-crm.html`, ~line 1213).
 * Before this, `(protected)/layout.tsx` was a bare auth gate and no page
 * could be reached except by typing its URL.
 *
 * A Client Component only because active-route highlighting needs
 * `usePathname()` and the Administration group is collapsible. Everything
 * it renders is decided upstream: `buildNavModel` (a pure function over the
 * `UserContext`) already dropped every item the user lacks `view` on, so
 * this component never sees a link it should not draw and holds no
 * permission logic of its own.
 */
const ICONS: Record<NavIconId, (props: { className?: string }) => React.ReactElement> = {
  dashboard: DashboardIcon,
  leads: LeadsIcon,
  followup: FollowUpIcon,
  customers: CustomersIcon,
  team: TeamIcon,
  report: ReportIcon,
  search: SearchIcon,
  admin: AdminIcon,
};

/**
 * `/leads` matches `/leads`, `/leads/new` and `/leads/abc/edit`, but must
 * not let `/admin/users` light up a hypothetical `/admin` item — hence the
 * explicit `/` boundary rather than a bare `startsWith`.
 */
function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar({ nav }: { nav: NavModel }) {
  const pathname = usePathname();
  const adminActive = nav.adminItems.some((item) => isActive(pathname, item.href));
  const [adminOpen, setAdminOpen] = useState(adminActive);
  const showAdmin = nav.adminItems.length > 0;

  return (
    <nav
      aria-label="প্রধান মেনু"
      className="flex w-full shrink-0 flex-col gap-1 bg-ink px-4 py-6 md:h-dvh md:w-[220px] md:overflow-y-auto"
    >
      <Link
        href={nav.items[0]?.href ?? "/"}
        className="mb-2 flex items-center gap-2.5 border-b border-white/[0.12] px-2 pb-5"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-white p-1">
          <Image
            src="/logo-mark.png"
            alt=""
            width={36}
            height={36}
            className="size-full object-contain"
          />
        </span>
        <span className="font-display text-sm font-semibold leading-tight text-white">
          Inspire Broadband
          <span className="block font-sans text-xs font-normal text-[#9AA3C0]">Sales CRM</span>
        </span>
      </Link>

      {nav.items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(navItemClass, active && navItemActiveClass)}
          >
            <Icon />
            {item.label}
            {item.count !== undefined && item.count > 0 ? (
              <span className={cn(navCountClass, active && navCountActiveClass)}>{item.count}</span>
            ) : null}
          </Link>
        );
      })}

      {showAdmin ? (
        <>
          <button
            type="button"
            onClick={() => setAdminOpen((open) => !open)}
            aria-expanded={adminOpen}
            aria-controls="admin-nav-group"
            className={cn(navItemClass, "cursor-pointer", adminActive && navItemActiveClass)}
          >
            <AdminIcon />
            Administration
            <ChevronRightIcon
              className={cn("ml-auto transition-transform", adminOpen && "rotate-90")}
            />
          </button>
          {adminOpen ? (
            <div id="admin-nav-group" className="flex flex-col gap-0.5">
              {nav.adminItems.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      navItemClass,
                      "py-2 pl-[34px] text-sm",
                      active && navItemActiveClass,
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ) : null}
        </>
      ) : null}

      <DataTools tools={nav.tools} />
    </nav>
  );
}
