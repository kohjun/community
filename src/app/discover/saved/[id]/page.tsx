import Link from "next/link";
import { formatDateTime, formatNumber } from "@/lib/ui-format";
import { currentActor } from "@/server/identity";
import { getDatabase } from "@/db/client";
import { savedSearchService } from "@/server/saved-search-service";
import { ParticipationShell, ParticipationLogin } from "@/components/participation-shell";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const actor = await currentActor();
  if (!actor) return <ParticipationLogin />;
  const { id } = await params,
    page = Number((await searchParams).page ?? 1),
    result = await savedSearchService(getDatabase()).matches(actor, id, page);
  return (
    <ParticipationShell>
      <header className="participation-heading saved-search-heading">
        <h1>저장한 조건에 맞는 모임</h1>
        <Link className="participation-secondary" href="/discover/saved">
          저장 조건 관리
        </Link>
      </header>
      <div className="growth-list saved-search-results">
        {result.items.map((p) => (
          <article key={p.id} className="maturity-panel ui-row">
            <h2>
              <Link className="ui-row-link" href={"/events/" + p.id}>
                {p.title}
              </Link>
            </h2>
            <p className="event-meta">
              {p.location && <span>{p.location}</span>}
              {p.starts_at && <span>{formatDateTime(new Date(p.starts_at))}</span>}
            </p>
            <p>사전 참가비 {formatNumber(p.amount)}원 (현장 비용 별도)</p>
          </article>
        ))}
      </div>
      {!result.items.length && <p>현재 조건에 맞는 모집이 없어요.</p>}
      {(page > 1 || result.hasMore) && (
        <nav className="ops-pagination" aria-label="검색 결과 페이지">
          {page > 1 && (
            <Link className="participation-secondary" href={"?page=" + (page - 1)}>
              이전
            </Link>
          )}
          <span aria-current="page">{formatNumber(page)}페이지</span>
          {result.hasMore && (
            <Link className="participation-secondary" href={"?page=" + (page + 1)}>
              다음
            </Link>
          )}
        </nav>
      )}
    </ParticipationShell>
  );
}
