import Link from "next/link";
import { MapPin, Zap, BookOpen, CalendarDays } from "lucide-react";
import { ParticipationShell } from "@/components/participation-shell";
import { OperatorContact } from "@/components/operator-contact";
import { publicPageMetadata } from "@/domain/search-visibility";
export function generateMetadata() {
  return publicPageMetadata("/about");
}
export default function Page() {
  return (
    <ParticipationShell advertising={false}>
      <article className="safety-page policy-content">
        <header className="safety-heading">
          <div>
            <h1>슬리퍼 소개</h1>
            <p>지역과 관심사로 모임을 찾고 직접 열 수 있습니다.</p>
          </div>
        </header>
        <nav className="detail-directory about-directory" aria-label="모임 찾기와 개설">
          <Link href="/lightning">
            <Zap aria-hidden="true" />
            <span>
              번개 모임 찾기<small>일정과 참가 조건 확인</small>
            </span>
          </Link>
          <Link href="/map">
            <MapPin aria-hidden="true" />
            <span>
              장소 둘러보기<small>지도에서 근처 행사 찾기</small>
            </span>
          </Link>
          <Link href="/archive">
            <BookOpen aria-hidden="true" />
            <span>
              기획 자료 찾기<small>모임 후기와 진행 자료</small>
            </span>
          </Link>
          <Link href="/hosting-guide">
            <CalendarDays aria-hidden="true" />
            <span>
              처음 모임 열기<small>4주 운영 계획 작성</small>
            </span>
          </Link>
        </nav>
        <section className="safety-card">
          <h2>주최 문의</h2>
          <p>활동 지역, 관심 분야, 진행 경험을 이메일로 보내주세요.</p>
          <p>
            현재 외부 결제 자동 연동과 사업자 정보는 준비 중이에요. 유료 거래와 정산의 운영 조건은
            정식 안내 후 적용합니다.
          </p>
        </section>
        <OperatorContact />
      </article>
    </ParticipationShell>
  );
}
