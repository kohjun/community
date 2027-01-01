import { currentActor } from "@/server/identity";
import { getDatabase } from "@/db/client";
import { communityGrowthService } from "@/server/community-growth-service";
import { ParticipationShell, ParticipationLogin } from "@/components/participation-shell";
import { MeetingIdeas } from "@/components/meeting-ideas";
import { z } from "zod";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sourceEventId?: string; page?: string }>;
}) {
  const actor = await currentActor();
  if (!actor) return <ParticipationLogin />;
  const q = await searchParams,
    source = z.uuid().safeParse(q.sourceEventId);
  const page = z.coerce.number().int().min(1).max(1000).catch(1).parse(q.page);
  return (
    <ParticipationShell>
      <MeetingIdeas
        initialPage={page}
        initial={await communityGrowthService(getDatabase()).ideas(actor, page)}
        sourceEventId={source.success ? source.data : null}
      />
    </ParticipationShell>
  );
}
