import Link from "next/link";

/**
 * Not-found page for the doctor profile segment. Shown when the id is
 * missing, malformed or belongs to an unverified doctor.
 */
export default function DoctorNotFound() {
  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-card border border-divider bg-surface-subtle px-4 py-12 text-center">
        <h1 className="text-xl font-semibold leading-8 text-ink">
          Doctor not found
        </h1>
        <p className="mx-auto mt-2 max-w-md text-base leading-7 text-ink-muted">
          This doctor is not available on Lazarus. They may have been removed,
          or the link may be out of date.
        </p>
        <Link
          href="/patient/doctors"
          className="mt-6 inline-flex h-[50px] min-w-44 items-center justify-center rounded-full bg-brand-700 px-6 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600"
        >
          Back to doctors
        </Link>
      </div>
    </div>
  );
}
