import { redirect } from "next/navigation";
import AppHeader from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";

/**
 * Server layout for the patient area. It checks the session and role so
 * every page below it can assume a signed-in patient.
 */
export default async function PatientLayout({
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

  // A missing profile row defaults to patient, the safer option.
  if (profile?.role === "doctor") {
    redirect("/doctor");
  }

  const name = profile?.full_name?.trim() || user.email || "Patient";

  return (
    <div className="min-h-screen bg-surface">
      <AppHeader name={name} />
      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6">
        {children}
      </main>
    </div>
  );
}
