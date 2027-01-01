import { formatNumber } from "@/lib/ui-format";
import { AdminAccessNotice } from "@/components/admin-access-notice";
import { launchPreparation } from "@/server/launch-preparation";
import Link from "next/link";
import { ParticipationShell } from "@/components/participation-shell";
import { ReleaseReadinessPanel } from "@/components/release-readiness";
import { getDatabase } from "@/db/client";
import { AppError } from "@/server/errors";
import { currentActor } from "@/server/identity";
import { releaseReadinessService } from "@/server/release-readiness-service";

export const dynamic = "force-dynamic";
export default async function Page() {
  let data;
  let content;
  try {
    data = await releaseReadinessService(getDatabase()).snapshot(await currentActor());
    content = await launchPreparation(getDatabase(), await currentActor());
  } catch (error) {
    if (!(error instanceof AppError) || !["UNAUTHENTICATED", "FORBIDDEN"].includes(error.code))
      throw error;
    return <AdminAccessNotice title="실서비스 연결 준비" path="/admin/readiness" />;
  }
  return (
    <ParticipationShell advertising={false}>
      <ReleaseReadinessPanel data={data} />
      {content && (
        <section className="staff-launch-content">
          <h2>실제 콘텐츠 준비</h2>
          <p>샘플을 제외한 공개 상태를 확인해요. 콘텐츠 수가 실제 고객 실적을 뜻하지는 않아요.</p>
          <dl className="launch-content">
            <div>
              <dt>관리자</dt>
              <dd>{formatNumber(content.administrators)}명</dd>
            </div>
            <div>
              <dt>예정 모집</dt>
              <dd>{formatNumber(content.upcoming)}개</dd>
            </div>
            <div>
              <dt>공개 자료</dt>
              <dd>{formatNumber(content.materials)}개</dd>
            </div>
            <div>
              <dt>일반 글</dt>
              <dd>{formatNumber(content.stories)}개</dd>
            </div>
            <div>
              <dt>샘플</dt>
              <dd>{formatNumber(content.samples)}개</dd>
            </div>
          </dl>
          <p>
            첫 운영 목표는 한 지역에서 주최자 3~5명, 실제 모임 3회, 공개 진행 자료 3개예요. 주최자가
            동의한 일정과 자료만 등록하고 예시 모임과 실제 모집을 구분해주세요.
          </p>
          <div className="safety-links">
            <Link href="/hosting-guide">4주 운영 가이드</Link>
            <Link href="/archive">자료 발행</Link>
            <Link href="/lightning">모임 준비</Link>
          </div>
        </section>
      )}
    </ParticipationShell>
  );
}
