import { Spinner } from "@/components/Skeletons";

export default function Loading() {
  return (
    <div className="loading-container">
      <Spinner label="Loading CampusMart" />
    </div>
  );
}
