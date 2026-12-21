"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { registerAction } from "@/actions/auth";
import SubmitButton from "./SubmitButton";
import { FieldError, FormMessage } from "./FormField";

export default function RegisterForm({ next }: { next: string }) {
  const [state, action] = useActionState(registerAction, {});
  const [role, setRole] = useState(state.values?.role ?? "buyer");
  return (
    <form action={action} noValidate>
      <input type="hidden" name="next" value={next} />
      <label htmlFor="name">Full name</label>
      <input id="name" name="name" autoComplete="name" defaultValue={state.values?.name} aria-describedby="name-err" required />
      <FieldError id="name-err" errors={state.errors?.name} />
      <label htmlFor="email">Email address</label>
      <input id="email" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} aria-describedby="email-err" required />
      <FieldError id="email-err" errors={state.errors?.email} />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="new-password" aria-describedby="password-err" required />
      <FieldError id="password-err" errors={state.errors?.password} />
      <label htmlFor="role">Account type</label>
      <select id="role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
        <option value="buyer">Buyer</option>
        <option value="vendor">Vendor</option>
      </select>
      <FieldError id="role-err" errors={state.errors?.role} />
      {role === "vendor" ? (
        <>
          <label htmlFor="vendorName">Store name</label>
          <input id="vendorName" name="vendorName" defaultValue={state.values?.vendorName} aria-describedby="vendor-err" />
          <FieldError id="vendor-err" errors={state.errors?.vendorName} />
          <p className="muted">New stores are reviewed by an administrator before they appear publicly.</p>
        </>
      ) : null}
      <FormMessage message={state.message} />
      <SubmitButton pendingText="Creating account…" className="">Create Account</SubmitButton>
      <p className="auth-alt">
        Already have an account? <Link href={next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login"}>Login</Link>
      </p>
    </form>
  );
}
