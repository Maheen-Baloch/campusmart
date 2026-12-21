import { Suspense } from "react";
import AreaSidebar from "@/components/AreaSidebar";
import { AreaSkeleton } from "@/components/Skeletons";
import { requireRole } from "@/lib/dal";

async function Gate({ children }: { children: React.ReactNode }) {
  await requireRole("admin");
  return <>{children}</>;
}

const links = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/vendors", label: "Vendors" },
  { href: "/admin/products", label: "Listings" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/reports", label: "Reports" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="account-layout">
      <AreaSidebar title="Admin Panel" links={links} />
      <div className="account-content">
        <Suspense fallback={<AreaSkeleton />}>
          <Gate>{children}</Gate>
        </Suspense>
      </div>
    </div>
  );
}
