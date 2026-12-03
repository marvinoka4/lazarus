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
