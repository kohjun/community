import { ParticipationShell } from "@/components/participation-shell";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

export default function Loading() {
  return (
    <ParticipationShell advertising={false}>
      <LoadingSkeleton label="페이지 불러오는 중" rows={5} />
    </ParticipationShell>
  );
}
