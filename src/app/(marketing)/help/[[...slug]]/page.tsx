import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { articlesBySection, findArticle, helpArticles } from "@/content/help";
import { Spinner } from "@/components/Skeletons";
import Breadcrumbs from "@/components/Breadcrumbs";

type Props = { params: Promise<{ slug?: string[] }> };

/** SSG: the index and every article are pre-built at `next build`. */
export function generateStaticParams() {
  return [{ slug: [] as string[] }, ...helpArticles.map((a) => ({ slug: a.slug.split("/") }))];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = slug?.length ? findArticle(slug.join("/")) : undefined;
  return article ? { title: article.title, description: article.summary } : { title: "Help Centre", description: "Answers about buying, selling and your CampusMart account." };
}

async function HelpContent({ params }: Props) {
  const { slug } = await params;
  if (!slug?.length) {
    return (
      <div className="help-page">
        <h1>CampusMart Help Centre</h1>
        <p>How can we help you?</p>
        {articlesBySection().map(({ section, articles }) => (
          <section key={section} aria-label={section}>
            <h2 className="help-section">{section}</h2>
            <div className="help-grid">
              {articles.map((a) => (
                <Link href={`/help/${a.slug}`} className="help-card" key={a.slug}>
                  <h3>{a.title}</h3>
                  <p>{a.summary}</p>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }
  const article = findArticle(slug.join("/"));
  if (!article) notFound();
  return (
    <article className="help-article">
      <Breadcrumbs items={[{ label: "Help Centre", href: "/help" }, { label: article.section }, { label: article.title }]} />
      <h1>{article.title}</h1>
      {article.body.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      <p><Link href="/help">← Back to Help Centre</Link></p>
    </article>
  );
}

export default function HelpPage(props: Props) {
  return (
    <Suspense fallback={<Spinner label="Loading help" />}>
      <HelpContent {...props} />
    </Suspense>
  );
}
