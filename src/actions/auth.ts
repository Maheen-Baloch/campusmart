"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { users, vendors } from "@/db/schema";
import { DUMMY_HASH, hashPassword, verifyPassword } from "@/lib/password";
import { loginLimiter } from "@/lib/rate-limit";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";
import { slugify } from "@/lib/slug";
import { fieldErrors, loginSchema, registerSchema } from "@/lib/validation";
import { logger, timed } from "@/lib/logger";
import type { FormState } from "./types";

async function startSession(userId: number, role: "buyer" | "vendor" | "admin") {
  const token = await signSession({ sub: userId, role });
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
}

function defaultDestination(role: "buyer" | "vendor" | "admin"): string {
  return role === "vendor" ? "/vendor/dashboard" : role === "admin" ? "/admin" : "/";
}

/** A plain "/" means "no particular page was requested", so the role's own landing page wins. */
function destinationFor(next: string, role: "buyer" | "vendor" | "admin"): string {
  const fallback = defaultDestination(role);
  const safe = safeRedirectPath(next, fallback);
  return safe === "/" ? fallback : safe;
}

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  const next = String(formData.get("next") ?? "");
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), values: { email: String(formData.get("email") ?? "") } };
  }
  const { email, password } = parsed.data;

  // Basic brute-force protection: 5 attempts / 15 min per (ip + email).
  const key = `${await clientIp()}|${email}`;
  const limit = loginLimiter.hit(key);
  if (!limit.allowed) {
    logger.warn("login rate limited", { email });
    return {
      message: `Too many login attempts. Please try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      values: { email },
    };
  }

  const [user] = await db
    .select({ id: users.id, role: users.role, passwordHash: users.passwordHash })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);
  // Always run bcrypt, even for unknown emails, so timing does not reveal which emails exist.
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) {
    return { message: "Invalid email or password.", values: { email } };
  }

  loginLimiter.reset(key);
  await startSession(user.id, user.role);
  logger.info("login", { userId: user.id, role: user.role });
  // redirect() works by throwing, so it must stay outside any try/catch.
  redirect(destinationFor(next, user.role));
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = {
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
    vendorName: formData.get("vendorName") || undefined,
  };
  const values = {
    name: String(raw.name ?? ""),
    email: String(raw.email ?? ""),
    role: String(raw.role ?? "buyer"),
    vendorName: String(raw.vendorName ?? ""),
  };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const { name, email, password, role, vendorName } = parsed.data;
  const next = String(formData.get("next") ?? "");

  const exists = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
  if (exists.length) return { errors: { email: ["An account with this email already exists"] }, values };

  const passwordHash = await hashPassword(password);
  let destination = "/";
  try {
    const created = await timed("action:register", () =>
      db.transaction(async (tx) => {
        const [u] = await tx.insert(users).values({ email, passwordHash, name, role }).returning({ id: users.id, role: users.role });
        if (role === "vendor") {
          const base = slugify(vendorName!) || "store";
          let slug = base;
          for (let i = 2; ; i++) {
            const taken = await tx.select({ id: vendors.id }).from(vendors).where(sql`${vendors.slug} = ${slug}`).limit(1);
            if (!taken.length) break;
            slug = `${base}-${i}`;
          }
          // New vendors start as "pending" until an admin approves them.
          await tx.insert(vendors).values({ ownerId: u.id, slug, name: vendorName!, status: "pending", imageUrl: "/vendors/default.webp" });
        }
        return u;
      }),
    );
    await startSession(created.id, created.role);
    destination = destinationFor(next, created.role);
  } catch (err) {
    // 23505 = unique_violation: two sign-ups raced for the same email.
    if ((err as { code?: string }).code === "23505") {
      return { errors: { email: ["An account with this email already exists"] }, values };
    }
    throw err;
  }
  redirect(destination);
}

export async function logoutAction(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}
