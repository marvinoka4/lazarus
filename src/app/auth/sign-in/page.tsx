import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: "Sign in | Lazarus by CureSync",
};

export default function SignInPage() {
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

          <h1 className="text-xl font-semibold text-ink">Welcome back</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Sign in to see a doctor or open your health record.
          </p>

          <div className="mt-6">
            <SignInForm />
          </div>

          <p className="mt-6 text-center text-sm text-ink-muted">
            New here?{" "}
            <Link
              href="/auth/sign-up"
              className="font-medium text-brand-800 underline-offset-2 hover:underline"
            >
              Create an account
            </Link>
          </p>
        </div>

        <div className="mt-4 rounded-2xl border border-[#EAECF0] bg-[#EFF8FF] p-4">
          <p className="text-sm font-medium text-[#175CD3]">Demo accounts</p>
          <p className="mt-1 text-sm text-ink-muted">
            Patient: demo.patient@lazarus.ng
            <br />
            Doctor: demo.doctor@lazarus.ng
            <br />
            Password: lazarus-demo
          </p>
        </div>
      </div>
    </main>
  );
}
