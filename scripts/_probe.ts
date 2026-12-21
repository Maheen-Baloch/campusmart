import "./_env";
import { queryCatalogue, queryCategoryPage, queryProductDetail } from "../src/db/queries/catalogue";
import { parseCatalogueParams } from "../src/lib/validation";
import { pool } from "../src/db/client";

async function main() {
  const p1 = await queryCatalogue(parseCatalogueParams({ limit: "5" }));
  console.log("page1", p1.total, p1.items.map((i) => i.id), p1.hasNext, p1.hasPrev);
  const p2 = await queryCatalogue(parseCatalogueParams({ limit: "5", cursor: p1.nextCursor! }));
  console.log("page2", p2.items.map((i) => i.id), p2.hasNext, p2.hasPrev);
  const back = await queryCatalogue(parseCatalogueParams({ limit: "5", cursor: p2.prevCursor!, dir: "prev" }));
  console.log("back ", back.items.map((i) => i.id), back.hasNext, back.hasPrev, "equals page1:", JSON.stringify(back.items.map(i=>i.id)) === JSON.stringify(p1.items.map(i=>i.id)));
  for (const sort of ["price_asc", "price_desc"]) {
    const a = await queryCatalogue(parseCatalogueParams({ limit: "4", sort }));
    const b = await queryCatalogue(parseCatalogueParams({ limit: "4", sort, cursor: a.nextCursor! }));
    console.log(sort, a.items.map((i) => i.priceCents / 100), "->", b.items.map((i) => i.priceCents / 100));
    const back2 = await queryCatalogue(parseCatalogueParams({ limit: "4", sort, cursor: b.prevCursor!, dir: "prev" }));
    console.log("  back ok:", JSON.stringify(back2.items.map(i=>i.id)) === JSON.stringify(a.items.map(i=>i.id)));
  }
  const s = await queryCatalogue(parseCatalogueParams({ q: "second-hand calculus textbook", category: "books", min: "500", max: "5000" }));
  console.log("search", s.total, s.items.map((i) => `${i.title} ${i.priceCents / 100}`));
  const cat = await queryCategoryPage("books/engineering/mechanics");
  console.log("category", cat?.category.name, cat?.breadcrumbs.map((b) => b.name), cat?.children.length);
  console.log("category 404:", await queryCategoryPage("books/nope"));
  const d = await queryProductDetail(p1.items[0].id);
  console.log("detail", d?.title, d?.images, d?.avgRating, d?.reviewCount);
  await pool.end();
}
main();
