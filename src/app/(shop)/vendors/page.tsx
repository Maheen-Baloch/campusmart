import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getVendorDirectory } from "@/db/cached";

export const metadata: Metadata = { title: "Campus Vendors", description: "Discover trusted sellers in your university community.", alternates: { canonical: "/vendors" } };

/** ISR: cached directory, revalidated every 60 s and whenever the `vendors` tag is invalidated. */
export default async function VendorsPage() {
  const vendors = await getVendorDirectory();
  return (
    <div className="section">
      <h1 className="category-title">Our Campus Vendors</h1>
      <p>Discover trusted sellers in your university community.</p>
      <div className="vendor-grid">
        {vendors.map((v) => (
          <div className="vendor-card" key={v.id}>
            <Image src={v.imageUrl} alt="" width={360} height={190} className="vendor-image" sizes="(max-width: 768px) 100vw, 33vw" />
            <h2>{v.name}</h2>
            <p>{v.description}</p>
            <p>{v.productCount} Products Available</p>
            <Link href={`/vendors/${v.slug}`}>Visit Store</Link>
          </div>
        ))}
      </div>
    </div>
  );
}
