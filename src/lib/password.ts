import bcrypt from "bcryptjs";

const COST = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** A real hash of a random string, compared against when the email is unknown so that
 * "unknown email" and "wrong password" take the same time (no user enumeration by timing). */
export const DUMMY_HASH = bcrypt.hashSync("not-a-real-password-for-timing", COST);
