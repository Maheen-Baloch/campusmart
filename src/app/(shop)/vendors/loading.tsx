import { ProductGridSkeleton } from "@/components/Skeletons";

export default function Loading() {
  return <div className="section"><ProductGridSkeleton count={3} /></div>;
}
