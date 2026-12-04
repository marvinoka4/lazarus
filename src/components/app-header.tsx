import Image from "next/image";
import Link from "next/link";
import HeaderNav from "./header-nav";
import type { NavRole } from "./nav-links";
import SignOutButton from "./sign-out-button";

type AppHeaderProps = {
  /** The signed-in user's full name, fetched by the layout. */
  name: string;
  /** Decides which main links are shown. */
  role: NavRole;
};

/**
 * Sticky top header shared by the patient and doctor areas.
 * The name arrives as a prop so the layout does the profile fetch once.
 */
export default function AppHeader({ name, role }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-divider bg-surface">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
        <Link
          href={role === "doctor" ? "/doctor" : "/patient"}
          className="flex min-h-11 shrink-0 items-center"
          aria-label="CureSync home"
        >
          <Image
            src="/brand/logo-curesync.webp"
            alt="CureSync"
            width={120}
            height={32}
            className="h-8 w-auto"
            priority
          />
        </Link>

        <div className="flex min-w-0 items-center gap-4">
          <p
            className="hidden truncate text-sm font-medium leading-[22px] text-ink md:block"
            title={name}
          >
            {name}
          </p>
          <SignOutButton />
        </div>
      </div>
      <HeaderNav role={role} />
    </header>
  );
}
