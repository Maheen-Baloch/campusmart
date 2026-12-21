/**
 * Unlike a layout, a template is re-created on every navigation. We use that to replay a short
 * fade-in on each page change (a layout would keep its DOM and the animation would only run once).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
