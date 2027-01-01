import Link from "next/link";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/identity";
import { authConfiguration } from "@/server/auth-config";
import { EmailSignup } from "@/components/email-signup";
import { communityService } from "@/server/community-service";
import { getDatabase } from "@/db/client";
import { safeProfileReturnTo } from "@/domain/profile";
import { ProfileOnboarding } from "@/components/profile-onboarding";
import { ParticipationShell } from "@/components/participation-shell";

export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const query = await searchParams;
  const returnTo = safeProfileReturnTo(query.returnTo);
  const { actor, authenticatedId } = await currentIdentity();
  if (authenticatedId && !actor) redirect("/settings/account");
  if (!actor && authConfiguration()) return <EmailSignup returnTo={returnTo} />;
  if (!actor)
    return (
      <ParticipationShell>
        <section className="profile-onboarding onboarding-guest">
          <h1>회원가입</h1>
          <p>로그인 후 모임 신청에 쓸 닉네임과 연락처를 등록하세요.</p>
          <Link
            className="account-primary"
            href={
              "/login?returnTo=" +
              encodeURIComponent("/signup?returnTo=" + encodeURIComponent(returnTo))
            }
          >
            로그인하기
          </Link>
        </section>
      </ParticipationShell>
    );
  const initial = await communityService(getDatabase()).me(actor);
  return <ProfileOnboarding initial={initial} returnTo={returnTo} />;
}
