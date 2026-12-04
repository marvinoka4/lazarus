"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActivePath, navLinksForRole, type NavRole } from "./nav-links";

/**
 * Main links for the signed-in role. The row never wraps and scrolls
 * sideways if the screen is too narrow for all the links.
 */
export default function HeaderNav({ role }: { role: NavRole }) {
  const pathname = usePathname();
  const links = navLinksForRole(role);

  return (
    <nav aria-label="Main" className="hidden border-t border-divider md:block">
      <ul className="mx-auto flex max-w-5xl gap-1 overflow-x-auto whitespace-nowrap px-4">
        {links.map((link) => {
          const active = isActivePath(pathname, link.href);
          return (
            <li key={link.href} className="shrink-0">
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center border-b-2 px-3 text-sm font-medium leading-[22px] ${
                  active
                    ? "border-brand-600 text-brand-800"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
