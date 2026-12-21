import AreaHeader from "@/components/AreaHeader";

export default function VendorGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to main content</a>
      <AreaHeader label="Vendor" />
      <main id="main">{children}</main>
    </>
  );
}
