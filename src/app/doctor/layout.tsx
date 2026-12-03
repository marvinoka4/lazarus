import { redirect } from "next/navigation";
import AppHeader from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";

/**
 * Server layout for the doctor area. Only verified doctors reach the
 * pages below; everyone else is sent back to the patient area.
 */
export default async function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
      <AppHeader name={name} />
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6">
        {children}
      </main>
    </div>
  );
}
