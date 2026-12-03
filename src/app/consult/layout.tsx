import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import AppHeader from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";

/**
 * Checks the session for the consultation area. Both patients and doctors
 * may join a call, so the role is not used to redirect. It only decides
 * which header links are shown. Access to each call is checked by the page.
 */
async function ConsultGuard({ children }: { children: React.ReactNode }) {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/sign-in");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .single();

  // A missing profile row defaults to patient, the safer option.
  const role = profile?.role === "doctor" ? "doctor" : "patient";
  const name =
    profile?.full_name?.trim() ||
    user.email ||
    (role === "doctor" ? "Doctor" : "Patient");

  return (
    <div className="min-h-screen bg-surface">
      <AppHeader name={name} role={role} />
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6">
        {children}
      </main>
    </div>
  );
}

// The session check reads cookies, so it runs inside a Suspense boundary.
export default function ConsultLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface" />}>
      <ConsultGuard>{children}</ConsultGuard>
    </Suspense>
  );
}
