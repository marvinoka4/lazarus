export type NavRole = "patient" | "doctor";

export type NavLink = {
  label: string;
  href: string;
};

const PATIENT_LINKS: readonly NavLink[] = [
  { label: "Find doctors", href: "/patient/doctors" },
  { label: "My appointments", href: "/patient/appointments" },
  { label: "Health record", href: "/patient/record" },
];

const DOCTOR_LINKS: readonly NavLink[] = [
  { label: "Consultations", href: "/doctor" },
];

/** The header links for a role, in display order. */
export function navLinksForRole(role: NavRole): readonly NavLink[] {
  return role === "doctor" ? DOCTOR_LINKS : PATIENT_LINKS;
}

/**
 * True when the current path is the link target or sits below it.
 * "/patient/doctors-x" does not count as below "/patient/doctors".
 * A trailing slash on either side is ignored.
 */
export function isActivePath(pathname: string, href: string): boolean {
  const path = trimSlash(pathname);
  const target = trimSlash(href);
  return path === target || path.startsWith(`${target}/`);
}

function trimSlash(value: string): string {
  return value.length > 1 && value.endsWith("/") ? value.slice(0, -1) : value;
}

/** Names the icon a tab uses. The tab bar component maps each name to an icon. */
export type TabIcon = "home" | "search" | "calendar" | "record";

export type NavTab = {
  label: string;
  href: string;
  icon: TabIcon;
  /** When true, only the exact path is active (Home sits above the other tabs). */
  exact?: boolean;
};

const PATIENT_TABS: readonly NavTab[] = [
  { label: "Home", href: "/patient", icon: "home", exact: true },
  { label: "Find doctors", href: "/patient/doctors", icon: "search" },
  { label: "Appointments", href: "/patient/appointments", icon: "calendar" },
  { label: "Record", href: "/patient/record", icon: "record" },
];

const DOCTOR_TABS: readonly NavTab[] = [
  { label: "Home", href: "/doctor", icon: "home", exact: true },
];

/** The phone tab bar entries for a role, in display order. */
export function tabsForRole(role: NavRole): readonly NavTab[] {
  return role === "doctor" ? DOCTOR_TABS : PATIENT_TABS;
}

/** True when a tab should be highlighted for the current path. */
export function isActiveTab(pathname: string, tab: NavTab): boolean {
  return tab.exact
    ? trimSlash(pathname) === trimSlash(tab.href)
    : isActivePath(pathname, tab.href);
}
