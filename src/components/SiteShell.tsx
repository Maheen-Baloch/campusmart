import Header from "./Header";
import Footer from "./Footer";

/** Public chrome: skip link, header (with search), main landmark, footer. */
export default function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip-link">Skip to main content</a>
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}
