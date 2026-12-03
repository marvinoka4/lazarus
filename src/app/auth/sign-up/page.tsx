import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = {
  title: "Create account | Lazarus by CureSync",
};

export default function SignUpPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-white px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="rounded-2xl border border-[#DBDCE1] bg-white p-6 shadow-lg">
          <div className="mb-6 flex justify-center">
            <Image
              src="/brand/logo-curesync.webp"
              alt="CureSync"
              width={140}
              height={35}
              priority
            />
          </div>

          <h1 className="text-xl font-semibold text-ink">Create your account</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Book video consultations and keep your health record in one place.
          </p>

          <div className="mt-6">
            <SignUpForm />
          </div>

          <p className="mt-6 text-center text-sm text-ink-muted">
            Doctor accounts are set up by the platform, so there is no sign up
            for doctors.
          </p>

          <p className="mt-2 text-center text-sm text-ink-muted">
            Already have an account?{" "}
            <Link
              href="/auth/sign-in"
              className="font-medium text-brand-800 underline-offset-2 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
