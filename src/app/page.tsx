import type { Metadata } from "next";
import Image from "next/image";
import {
  CalendarCheck,
  FileText,
  ScrollText,
  Search,
  Video,
  type LucideIcon,
} from "lucide-react";
import AuthActions from "@/components/landing/auth-actions";
import RevivalFolder from "@/components/landing/revival-folder";

const REPO_URL = "https://github.com/marvinoka4/lazarus";
const TITLE = "Lazarus by CureSync: the house call is back";
const DESCRIPTION =
  "See a verified doctor by video and keep a health record you own and can download. A Kiroween 2026 entry.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Lazarus by CureSync",
    type: "website",
    locale: "en_GB",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

const revived: {
  icon: LucideIcon;
  title: string;
  was: string;
  lost: string;
  revived: string;
}[] = [
  {
    icon: Video,
    title: "The house call",
    was: "Your family doctor knew you and came to your door when you were unwell.",
    lost: "Clinics grew busy and travel got slow. Doctors had less time, and patients lost the one person who knew their story.",
    revived:
      "Book a video consultation with a verified doctor. You meet from your phone, wherever you are, with no queue.",
  },
  {
    icon: ScrollText,
    title: "The paper hospital card",
    was: "A card you carried to every visit. It held your history, and it was yours.",
    lost: "Records moved into hospital systems. Cards got lost or left behind, and patients could no longer see their own history.",
    revived:
      "After each visit, your doctor's notes and prescription are saved to a record you own. You can open it any time and download it as a PDF.",
  },
];

const steps: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Search,
    title: "Find a verified doctor",
    text: "Browse by specialty and see who is free.",
  },
  {
    icon: CalendarCheck,
    title: "Book a slot",
    text: "Pick a time in Lagos time. A slot cannot be booked twice.",
  },
  {
    icon: Video,
    title: "Meet on video",
    text: "Join from your phone. No app to install.",
  },
  {
    icon: FileText,
    title: "Keep your record",
    text: "Notes and prescriptions are saved for you to read and download.",
  },
];

function Credential({ label, email }: { label: string; email: string }) {
  return (
    <div className="rounded-input border border-divider bg-surface-subtle p-4">
      <p className="text-sm font-medium leading-[22px] text-ink-muted">
        {label}
      </p>
      <p className="mt-1 break-all font-mono text-base font-medium text-ink">
        {email}
      </p>
    </div>
  );
}

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <header className="mx-auto flex h-16 w-full max-w-5xl items-center px-4">
        <Image
          src="/brand/logo-curesync.webp"
          alt="CureSync"
          width={120}
          height={32}
          priority
          className="h-8 w-auto"
        />
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section
          aria-labelledby="hero-title"
          className="relative overflow-hidden bg-brand-200 bg-[url('/brand/wave-hero-mobile.svg')] bg-cover bg-center md:bg-[url('/brand/wave-hero-desktop.svg')]"
        >
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-10 md:grid-cols-2 md:py-16">
            <div className="space-y-6 text-center md:text-left">
              <p className="text-sm font-medium leading-[22px] text-brand-800">
                Lazarus by CureSync
              </p>
              <h1
                id="hero-title"
                className="text-[32px] font-semibold leading-10 text-ink md:text-5xl md:leading-[56px]"
              >
                The house call is back from the dead
              </h1>
              <p className="mx-auto max-w-md text-lg leading-7 text-ink md:mx-0">
                See a verified doctor by video, and keep a health record that
                belongs to you.
              </p>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:justify-start">
                <AuthActions />
              </div>
            </div>
            <RevivalFolder />
          </div>
        </section>

        {/* What we brought back */}
        <section
          aria-labelledby="revived-title"
          className="mx-auto max-w-5xl px-4 py-16"
        >
          <h2
            id="revived-title"
            className="text-2xl font-semibold leading-8 text-ink"
          >
            What we brought back
          </h2>
          <p className="mt-2 max-w-xl text-base leading-7 text-ink-muted">
            Healthcare buried two good things. Lazarus revives both.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {revived.map(({ icon: Icon, title, was, lost, revived: how }) => (
              <article
                key={title}
                className="rounded-card border border-border bg-surface p-6 shadow-xs"
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-brand-200 text-brand-800">
                  <Icon aria-hidden className="size-6" strokeWidth={1.5} />
                </span>
                <h3 className="mt-4 text-xl font-semibold leading-8 text-ink">
                  {title}
                </h3>
                <dl className="mt-3 space-y-4 text-base leading-7">
                  <div>
                    <dt className="text-sm font-medium text-ink-muted">
                      What it was
                    </dt>
                    <dd className="text-ink">{was}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-ink-muted">
                      Why it was lost
                    </dt>
                    <dd className="text-ink">{lost}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-medium text-brand-800">
                      How Lazarus revives it
                    </dt>
                    <dd className="text-ink">{how}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section
          aria-labelledby="how-title"
          className="bg-surface-subtle py-16"
        >
          <div className="mx-auto max-w-5xl px-4">
            <h2
              id="how-title"
              className="text-2xl font-semibold leading-8 text-ink"
            >
              How it works
            </h2>
            <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map(({ icon: Icon, title, text }, index) => (
                <li
                  key={title}
                  className="rounded-card border border-border bg-surface p-5"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-full bg-brand-200 text-brand-800">
                      <Icon aria-hidden className="size-5" strokeWidth={1.5} />
                    </span>
                    <span className="text-sm font-medium text-ink-muted">
                      Step {index + 1}
                    </span>
                  </div>
                  <h3 className="mt-3 text-lg font-semibold leading-7 text-ink">
                    {title}
                  </h3>
                  <p className="mt-1 text-sm leading-[22px] text-ink-muted">
                    {text}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Try it */}
        <section
          aria-labelledby="try-title"
          className="bg-brand-700 bg-[url('/brand/texture-teal.webp')] bg-cover bg-center py-16"
        >
          <div className="mx-auto max-w-5xl px-4">
            <div className="mx-auto max-w-xl rounded-sheet bg-surface p-6 shadow-lg">
              <h2
                id="try-title"
                className="text-2xl font-semibold leading-8 text-ink"
              >
                Try it
              </h2>
              <p className="mt-2 text-base leading-7 text-ink-muted">
                Sign in with these demo accounts to look around.
              </p>
              <div className="mt-4 space-y-3">
                <Credential
                  label="Demo patient"
                  email="demo.patient@lazarus.ng"
                />
                <Credential
                  label="Demo doctor"
                  email="demo.doctor@lazarus.ng"
                />
                <Credential label="Password for both" email="lazarus-demo" />
              </div>
              <p className="mt-4 rounded-input bg-info-bg p-3 text-sm leading-[22px] text-info">
                All data here is fictional. No payment is taken.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-surface-dark text-white">
        <div className="mx-auto max-w-5xl space-y-4 px-4 py-10">
          <Image
            src="/brand/logo-curesync-white.svg"
            alt="CureSync"
            width={120}
            height={32}
            className="h-8 w-auto"
          />
          <p className="text-base leading-7">
            Built with Kiro for Kiroween 2026, a CureSync project.
          </p>
          <p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-base font-medium text-brand-300 underline underline-offset-4 hover:text-white"
            >
              View the code on GitHub
            </a>
          </p>
          <p className="max-w-xl text-sm leading-[22px] text-white/75">
            The code is under the MIT licence. The CureSync name and brand are
            not covered by the MIT licence.
          </p>
        </div>
      </footer>
    </div>
  );
}
