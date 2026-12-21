import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, vendors, type Role } from "@/db/schema";
import { SESSION_COOKIE, verifySession } from "./session";

export type CurrentUser = { id: number; name: string; email: string; role: Role };

export const getSessionClaims = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySession(token);
});

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const claims = await getSessionClaims();
  if (!claims) return null;
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users)
    .where(eq(users.id, claims.sub))
    .limit(1);
  return row ?? null;
});

async function loginUrl(): Promise<string> {
  const path = (await headers()).get("x-pathname");
  return path ? `/login?next=${encodeURIComponent(path)}` : "/login";
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(await loginUrl());
  return user;
}

export async function requireRole(role: Role): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== role) notFound();
  return user;
}

export type VendorContext = {
  user: CurrentUser;
  vendor: { id: number; slug: string; name: string; status: "pending" | "approved" | "suspended" };
};

export async function requireVendor(): Promise<VendorContext> {
  const user = await requireRole("vendor");
  const [vendor] = await db
    .select({ id: vendors.id, slug: vendors.slug, name: vendors.name, status: vendors.status })
    .from(vendors)
    .where(eq(vendors.ownerId, user.id))
    .limit(1);
  if (!vendor) notFound();
  return { user, vendor };
}

export async function getUserOrNull(): Promise<CurrentUser | null> {
  return getCurrentUser();
}
