"use client";

import {
  CalendarDays,
  FileText,
  House,
  Search,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  isActiveTab,
  tabsForRole,
  type NavRole,
  type TabIcon,
} from "./nav-links";

const ICONS: Record<TabIcon, LucideIcon> = {
  home: House,
  search: Search,
  calendar: CalendarDays,
  record: FileText,
};

/**
 * Bottom tab bar for phones (below 768px). The header links take over from
 * 768px up. The active tab is shown in brand teal.
 */
export default function BottomTabBar({ role }: { role: NavRole }) {
  const pathname = usePathname();
  const tabs = tabsForRole(role);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex max-w-5xl">
        {tabs.map((tab) => {
          const active = isActiveTab(pathname, tab);
          const Icon = ICONS[tab.icon];
          return (
            <li key={tab.href} className="min-w-0 flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs leading-[19px] ${
                  active
                    ? "font-semibold text-brand-800"
                    : "font-medium text-ink-muted"
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`size-6 ${active ? "text-brand-600" : ""}`}
                  strokeWidth={active ? 2 : 1.5}
                />
                <span className="whitespace-nowrap">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
