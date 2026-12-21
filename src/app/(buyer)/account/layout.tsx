import { Suspense } from "react";
import AreaSidebar from "@/components/AreaSidebar";
import { AreaSkeleton } from "@/components/Skeletons";
import { requireUser } from "@/lib/dal";

async function Gate({ children }: { children: React.ReactNode }) {
  await requireUser(); // second-level protection (proxy.ts is the first)
  return <>{children}</>;
}

const links = [
  { href: "/account", label: "Dashboard" },
  { href: "/account/orders", label: "My Orders" },
  { href: "/account/wishlist", label: "My Wishlist" },
];

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="account-layout">
      <AreaSidebar title="My Account" links={links} />
      <div className="account-content">
        <Suspense fallback={<AreaSkeleton />}>
          <Gate>{children}</Gate>
        </Suspense>
      </div>
    </div>
  );
}
