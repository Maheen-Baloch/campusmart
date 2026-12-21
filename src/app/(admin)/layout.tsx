import AreaHeader from "@/components/AreaHeader";

export default function AdminGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to main content</a>
      <AreaHeader label="Admin" />
      <main id="main">{children}</main>
    </>
  );
}
