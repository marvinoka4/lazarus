"use client";

import { useActionState } from "react";
import { signUpAction, type AuthActionState } from "../actions";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState<AuthActionState, FormData>(
    signUpAction,
    null
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label
          htmlFor="fullName"
          className="text-sm font-medium text-ink"
        >
          Full name
        </label>
        <input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          placeholder="Ada Obi"
          className="h-11 rounded-[8px] border border-[#DBDCE1] px-3 text-base text-ink placeholder:text-[#A2A5B3] outline-none focus:border-brand-700"
        />
        {state?.fieldErrors?.fullName ? (
          <p className="text-sm text-error">{state.fieldErrors.fullName}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="email"
          className="text-sm font-medium text-ink"
        >
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          className="h-11 rounded-[8px] border border-[#DBDCE1] px-3 text-base text-ink placeholder:text-[#A2A5B3] outline-none focus:border-brand-700"
        />
        {state?.fieldErrors?.email ? (
          <p className="text-sm text-error">{state.fieldErrors.email}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="password"
          className="text-sm font-medium text-ink"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          placeholder="At least 8 characters"
          className="h-11 rounded-[8px] border border-[#DBDCE1] px-3 text-base text-ink placeholder:text-[#A2A5B3] outline-none focus:border-brand-700"
        />
        {state?.fieldErrors?.password ? (
          <p className="text-sm text-error">{state.fieldErrors.password}</p>
        ) : null}
      </div>

      {state?.error ? (
        <p className="text-sm text-error" role="alert">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="h-[50px] rounded-[8px] bg-brand-700 text-base font-semibold text-[#001719] transition-colors hover:bg-brand-600 disabled:opacity-60"
      >
        {pending ? "Creating account..." : "Create account"}
      </button>
    </form>
  );
}
