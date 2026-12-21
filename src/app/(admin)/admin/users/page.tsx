import type { Metadata } from "next";
import { queryAdminUsers } from "@/db/queries/admin";
import { requireRole } from "@/lib/dal";

export const metadata: Metadata = { title: "Manage Users", robots: { index: false } };

export default async function ManageUsers() {
  await requireRole("admin");
  const users = await queryAdminUsers();
  return (
    <div>
      <h1>Users</h1>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th></tr></thead>
          <tbody>{users.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.createdAt}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="muted">Latest 100 users.</p>
    </div>
  );
}
