import Link from "next/link";
import { SliperMark } from "@/components/sliper-mark";

export default function NotFound() {
  return (
    <main className="participation-page">
      <section className="error-page">
        <SliperMark className="sl-brand__mark" />
        <h1>페이지를 찾을 수 없습니다</h1>
        <p>주소가 잘못됐거나 페이지가 이동 또는 삭제됐습니다.</p>
        <div className="ui-actions">
          <Link href="/" className="participation-primary">
            홈으로 돌아가기
          </Link>
          <Link href="/search" className="participation-secondary">
            통합 검색
          </Link>
        </div>
      </section>
    </main>
  );
}
