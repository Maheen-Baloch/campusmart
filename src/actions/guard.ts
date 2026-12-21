import "server-only";
import { getCurrentUser, type CurrentUser } from "@/lib/dal";
import type { Role } from "@/db/schema";

/**
 * Server Actions are public HTTP endpoints, so each one re-checks authentication and role
 * itself (never trust that the page that rendered the form was protected).
 */
export async function actionUser(roles: Role | Role[]): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const allowed = Array.isArray(roles) ? roles : [roles];
  return allowed.includes(user.role) ? user : null;
}

export const NOT_ALLOWED = "You do not have permission to do that. Please log in with the right account.";
