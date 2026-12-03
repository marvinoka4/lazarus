import Image from "next/image";
import Link from "next/link";

/**
 * Patient dashboard, empty state (Figma 59193:61451).
 * The header and role check live in the patient layout.
 */
export default function PatientDashboardPage() {
  return (
    <main className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-5xl flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <Image
        src="/brand/illustration-records.webp"
        alt="A paper hospital folder that glows teal as it comes back to life"
        width={280}
        height={280}
        className="h-56 w-auto sm:h-64"
        priority
      />

      <div className="space-y-2">
        <h1 className="text-2xl font-semibold leading-8 text-ink">
          Welcome to Lazarus
        </h1>
        <p className="mx-auto max-w-md text-base leading-7 text-ink-muted">
          You have no consultations yet. Find a doctor, book a video visit, and
          your health record will start filling up here.
        </p>
      </div>

      <Link
        href="/patient/doctors"
        className="inline-flex h-[50px] min-w-44 items-center justify-center rounded-full bg-brand-700 px-6 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600"
      >
        Find a doctor
      </Link>
    </main>
  );
}
