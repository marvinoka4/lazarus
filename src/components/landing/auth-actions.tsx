import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

const primaryButton =
  "inline-flex h-[50px] min-w-44 items-center justify-center rounded-full bg-brand-700 px-6 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600";
const textLink =
  "inline-flex min-h-11 items-center justify-center px-2 text-base font-medium text-brand-800 underline-offset-4 hover:underline";

function SignedOutActions() {
  return (
    <>
      <Link href="/auth/sign-in" className={primaryButton}>
        Sign in
      </Link>
      <Link href="/auth/sign-up" className={textLink}>
        Create account
      </Link>
    </>
  );
}

/** Reads the session at request time and swaps Sign in for a dashboard link. */
async function SessionActions() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return <SignedOutActions />;
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  const href = profile?.role === "doctor" ? "/doctor" : "/patient";
  return (
    <Link href={href} className={primaryButton}>
      Go to my dashboard
    </Link>
  );
}

/**
 * Hero buttons. The signed-out buttons are the static fallback, so the page
 * shell stays prerendered and works even before the session check finishes.
 */
export default function AuthActions() {
  return (
    <Suspense fallback={<SignedOutActions />}>
      <SessionActions />
    </Suspense>
  );
}
