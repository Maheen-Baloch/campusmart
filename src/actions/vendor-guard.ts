import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { vendors } from "@/db/schema";
import { actionUser } from "./guard";

/** Vendor user + their storefront row, or null when not logged in as a vendor. */
export async function requireVendorForAction() {
  const user = await actionUser("vendor");
  if (!user) return null;
  const [vendor] = await db
    .select({ id: vendors.id, slug: vendors.slug, status: vendors.status })
    .from(vendors)
    .where(eq(vendors.ownerId, user.id))
    .limit(1);
  return vendor ? { user, vendor } : null;
}
