"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signInSchema, signUpSchema } from "@/lib/validators";

/**
 * Form state for useActionState. Field errors are keyed by form field name.
 */
export type AuthActionState = {
  error?: string;
  fieldErrors?: {
    fullName?: string;
    email?: string;
    password?: string;
  };
} | null;

export async function signInAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const errors = parsed.error.flatten().fieldErrors;
    return {
      error: "Please check your details and try again.",
      fieldErrors: {
        email: errors.email?.[0],
        password: errors.password?.[0],
      },
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { error: "Email or password is incorrect." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  // redirect() throws, so it must stay outside any try/catch.
  if (profile?.role === "doctor") {
    redirect("/doctor");
  }
  redirect("/patient");
}

export async function signUpAction(
  _state: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    const errors = parsed.error.flatten().fieldErrors;
    return {
      fieldErrors: {
        fullName: errors.fullName?.[0],
        email: errors.email?.[0],
        password: errors.password?.[0],
      },
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return {
      error:
        error.code === "user_already_exists"
          ? "This email is already registered. Try signing in instead."
          : "We could not create your account. Please try again.",
    };
  }

  if (!data.user) {
    return { error: "We could not create your account. Please try again." };
  }

  // Email confirmation is off, so the user is signed up and can go straight in.
  redirect("/patient");
}
