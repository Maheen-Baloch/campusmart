import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ProductCard from "@/components/ProductCard";
import { Spinner } from "@/components/Skeletons";
import { getVendorPage } from "@/db/cached";
import { queryVendorSlugs } from "@/db/queries/catalogue";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await queryVendorSlugs(20)).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getVendorPage(slug);
  if (!data) return { title: "Vendor not found" };
  return { title: data.vendor.name, description: data.vendor.description, alternates: { canonical: `/vendors/${slug}` } };
}

async function Store({ params }: Props) {
  const { slug } = await params;
  const data = await getVendorPage(slug);
  if (!data) notFound();
  const { vendor, products, total } = data;
  return (
    <div className="store-page">
      <div className="store-banner">
        <Image src={vendor.imageUrl} alt={vendor.name} width={280} height={220} priority />
        <div>
          <h1>{vendor.name}</h1>
          <p>{vendor.description}</p>
          <p>{total} Products Available</p>
        </div>
      </div>
      <section className="section">
        <h2>Products by {vendor.name}</h2>
        {products.length ? (
          <div className="product-grid">{products.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        ) : (
          <p className="muted">This store has no published products yet.</p>
        )}
        <p><Link href="/vendors">← Back to Vendors</Link></p>
      </section>
    </div>
  );
}

/** ISR: 20 stores pre-built, the rest on first visit. Revalidates every 60 s or on the vendor:<slug> tag. */
export default function VendorStore(props: Props) {
  return (
    <Suspense fallback={<div className="section"><Spinner label="Loading store" /></div>}>
      <Store {...props} />
    </Suspense>
  );
}
