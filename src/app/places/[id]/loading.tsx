import { MapPin } from "lucide-react";
import { ParticipationShell } from "@/components/participation-shell";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

export default function Loading() {
  return (
    <ParticipationShell advertising={false}>
      <header className="participation-heading">
        <h1>
          <MapPin size={30} aria-hidden="true" /> 장소 기록
        </h1>
      </header>
      <LoadingSkeleton label="장소 기록 불러오는 중" />
    </ParticipationShell>
  );
}
