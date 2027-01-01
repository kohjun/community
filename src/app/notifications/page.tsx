import Link from "next/link";
import { Bell } from "lucide-react";
import { currentActor } from "@/server/identity";
import { ParticipationShell } from "@/components/participation-shell";
import { UnifiedNotifications } from "@/components/unified-notifications";

export const dynamic = "force-dynamic";
export default async function Page() {
  if (!(await currentActor()))
    return (
      <ParticipationShell>
        <section className="participation-card inbox-login">
          <span className="inbox-empty-icon">
            <Bell size={24} aria-hidden="true" />
          </span>
          <h1>알림함</h1>
          <p>로그인하면 댓글과 모임 소식을 확인할 수 있습니다.</p>
          <Link className="participation-primary" href="/login?returnTo=%2Fnotifications">
            로그인하고 알림 확인
          </Link>
        </section>
      </ParticipationShell>
    );
  return <UnifiedNotifications />;
}
