import { Suspense } from "react";
import AreaSidebar from "@/components/AreaSidebar";
import { AreaSkeleton } from "@/components/Skeletons";
import { requireVendor } from "@/lib/dal";

async function Gate({ children }: { children: React.ReactNode }) {
  const { vendor } = await requireVendor();
  return (
    <>
      {vendor.status !== "approved" ? (
        <p className="banner" role="status">
          {vendor.status === "pending"
            ? "Your store is awaiting administrator approval. You can prepare listings now; they go public once you are approved."
            : "Your store is suspended, so your products are hidden from the public catalogue. Contact an administrator."}
        </p>
      ) : null}
      {children}
    </>
  );
}

const links = [
  { href: "/vendor/dashboard", label: "Dashboard" },
  { href: "/vendor/products", label: "My Products" },
  { href: "/vendor/orders", label: "My Orders" },
];

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="account-layout">
      <AreaSidebar title="Vendor Panel" links={links} />
      <div className="account-content">
        <Suspense fallback={<AreaSkeleton />}>
          <Gate>{children}</Gate>
        </Suspense>
      </div>
    </div>
  );
}
