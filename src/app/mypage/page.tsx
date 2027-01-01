import Link from "next/link";
import { currentActor } from "@/server/identity";
import { communityService } from "@/server/community-service";
import { participationService } from "@/server/participation-service";
import { getDatabase } from "@/db/client";
import { ParticipationShell } from "@/components/participation-shell";
import { MyPage } from "@/components/my-page";
import { MyPageNavigation } from "@/components/workspace-navigation";
import { ManagedEvents } from "@/components/managed-events";
import { ParticipationDashboard } from "@/components/participation-home";
import { HOSTED_EVENTS_HREF, MY_EVENTS_HREF, myPageSection } from "@/domain/workspace-navigation";
import { loginHref } from "@/domain/login-return";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const section = myPageSection(await searchParams);
  const actor = await currentActor();
  if (!actor) {
    const returnTo =
      section === "profile"
        ? "/mypage"
        : section === "hosting"
          ? HOSTED_EVENTS_HREF
          : MY_EVENTS_HREF;
    return (
      <ParticipationShell
        advertising={false}
        {...(section === "hosting" ? { activeSection: "management" as const } : {})}
      >
        <MyPageNavigation section={section} />
        <section className="account-page">
          <div className="account-empty">
            <h1>내 활동</h1>
            <p>로그인하면 프로필과 참가 신청, 운영 중인 모임을 확인할 수 있습니다.</p>
            <Link className="account-primary" href={loginHref(returnTo)}>
              로그인하기
            </Link>
          </div>
        </section>
      </ParticipationShell>
    );
  }
  const database = getDatabase();
  if (section === "hosting") {
    const initial = await participationService(database).managedEvents(actor);
    return (
      <ParticipationShell advertising={false} activeSection="management">
        <MyPageNavigation section={section} />
        <ManagedEvents initial={initial} embedded />
      </ParticipationShell>
    );
  }
  if (section === "participating") {
    const initial = await participationService(database).home(actor);
    return (
      <ParticipationShell advertising={false}>
        <MyPageNavigation section={section} />
        <ParticipationDashboard initial={initial} embedded />
      </ParticipationShell>
    );
  }
  const profile = await communityService(database).me(actor);
  return <MyPage initial={profile} />;
}
