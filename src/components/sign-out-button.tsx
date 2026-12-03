"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Signs the user out, then sends them to the sign-in page. */
export default function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/auth/sign-in");
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={pending}
      className="flex h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium leading-[22px] text-ink transition-colors hover:bg-surface-subtle disabled:opacity-60"
    >
      <LogOut size={16} strokeWidth={1.5} aria-hidden />
      {pending ? "Signing out" : "Sign out"}
    </button>
  );
}
