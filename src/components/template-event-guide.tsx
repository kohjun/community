import Link from "next/link";
import type { TemplateSnapshot } from "@/domain/library";
import { RecordBacklink } from "./record-discovery";
import { ParticipationShell } from "./participation-shell";
import { LibraryPlaybook } from "./library-playbook";
import { LibraryUsageTerms } from "./library-version-panel";
export function TemplateEventGuide({ postId, guide }: { postId: string; guide: TemplateSnapshot }) {
  return (
    <ParticipationShell>
      <div className="marketplace-heading archive-detail-heading">
        <div>
          <h1>행사 진행 가이드</h1>
          <p>
            {guide.title} ({guide.versionNumber ? "v" + guide.versionNumber : "버전 미확인"})
          </p>
          <small>원저작자 {guide.author}</small>
        </div>
        <Link className="participation-secondary" href={`/management/events/${postId}`}>
          행사 관리
        </Link>
      </div>
      <section className="marketplace-section">
        <h2>개설 당시 이용 조건</h2>
        {guide.usageTerms ? (
          <LibraryUsageTerms
            usageTerms={guide.usageTerms}
            allowDerivatives={guide.allowDerivatives ?? false}
            allowCommercialUse={guide.allowCommercialUse ?? false}
          />
        ) : (
          <p>
            버전 관리 도입 전의 행사입니다. 보존된 진행 가이드와 원작성자의 안내를 확인해주세요.
          </p>
        )}
        <Link
          className="library-source-link"
          href={`/archive/${guide.sourceId}${guide.versionNumber ? "?version=" + guide.versionNumber : ""}`}
        >
          원본 자료 보기
        </Link>
        <p>원본이 바뀌거나 삭제돼도 개설 당시 자료와 이용 조건이 유지돼요.</p>
      </section>
      <RecordBacklink postId={postId} />
      <LibraryPlaybook payload={guide} summary={guide.summary} showHeading={false} />
    </ParticipationShell>
  );
}
