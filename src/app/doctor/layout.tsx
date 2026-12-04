import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import AppHeader from "@/components/app-header";
import BottomTabBar from "@/components/bottom-tab-bar";
import { createClient } from "@/lib/supabase/server";

/**
 * Checks the session and role for the doctor area. Only doctors reach the
 * pages below; everyone else is sent back to the patient area.
 */
async function DoctorGuard({ children }: { children: React.ReactNode }) {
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

  // A missing profile row counts as a patient, so it is redirected too.
  if (profile?.role !== "doctor") {
    redirect("/patient");
  }

  const name = profile?.full_name?.trim() || user.email || "Doctor";

  return (
    <div className="min-h-screen bg-surface">
      <AppHeader name={name} role="doctor" />
      <main className="mx-auto w-full max-w-5xl px-4 pb-24 pt-6 md:pb-16">
        {children}
      </main>
      <BottomTabBar role="doctor" />
    </div>
  );
}

// The session check reads cookies, so it runs inside a Suspense boundary.
export default function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surface" />}>
      <DoctorGuard>{children}</DoctorGuard>
    </Suspense>
  );
}
