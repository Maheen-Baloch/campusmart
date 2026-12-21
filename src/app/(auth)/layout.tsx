import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <section className="auth-layout">
      <p className="auth-brand"><Link href="/" className="logo">CampusMart</Link></p>
      <main id="main">{children}</main>
    </section>
  );
}
