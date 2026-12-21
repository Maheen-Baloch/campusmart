import { NextResponse, type NextRequest } from "next/server";
import { pool } from "@/db/client";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

async function ownsOrder(orderId: number, userId: number): Promise<boolean> {
  const r = await pool.query("SELECT 1 FROM orders WHERE id = $1 AND buyer_id = $2", [orderId, userId]);
  return (r.rowCount ?? 0) > 0;
}
async function ownsProduct(productId: number, userId: number): Promise<boolean> {
  const r = await pool.query(
    "SELECT 1 FROM products p JOIN vendors v ON v.id = p.vendor_id WHERE p.id = $1 AND v.owner_id = $2",
    [productId, userId],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const claims = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  if (!claims) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }

  const notFound = () => NextResponse.rewrite(new URL("/__not-found", request.url), { status: 404 });

  const area = pathname.split("/")[1];
  const allowed = area === "admin" ? claims.role === "admin" : area === "vendor" ? claims.role === "vendor" : true;
  if (!allowed) return notFound();

  const order = pathname.match(/^\/account\/orders\/(\d{1,9})\/?$/);
  if (order && !(await ownsOrder(Number(order[1]), claims.sub))) return notFound();
  const edit = pathname.match(/^\/vendor\/products\/(\d{1,9})\/edit\/?$/);
  if (edit && claims.role === "vendor" && !(await ownsProduct(Number(edit[1]), claims.sub))) return notFound();

  const headers = new Headers(request.headers);
  headers.set("x-pathname", pathname + search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/account/:path*", "/vendor/:path*", "/admin/:path*"],
};
