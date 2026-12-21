"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/actions/auth";
import SubmitButton from "./SubmitButton";
import { FieldError, FormMessage } from "./FormField";

export default function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(loginAction, {});
  return (
    <form action={action} noValidate>
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email">Email address</label>
      <input id="email" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} aria-describedby="email-err" required />
      <FieldError id="email-err" errors={state.errors?.email} />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" aria-describedby="password-err" required />
      <FieldError id="password-err" errors={state.errors?.password} />
      <FormMessage message={state.message} />
      <SubmitButton pendingText="Logging in…" className="">Login</SubmitButton>
      <p className="auth-alt">
        Don&apos;t have an account? <Link href={next && next !== "/" ? `/register?next=${encodeURIComponent(next)}` : "/register"}>Register</Link>
      </p>
    </form>
  );
}
