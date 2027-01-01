import { HelpSection } from "./help-section";
import {
  CalendarDays,
  ClipboardList,
  Users,
  Megaphone,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import { publicPageMetadata } from "@/domain/search-visibility";
import Link from "next/link";
import { ParticipationShell } from "@/components/participation-shell";

export default function Page() {
  return (
    <ParticipationShell>
      <div className="safety-page policy-content help-guide">
        <header className="safety-heading">
          <h1>슬리퍼 이용 안내</h1>
          <Link href="/support">문의하기</Link>
        </header>
        <section aria-label="모임 이용 방법" className="guide-directory">
          <HelpSection id="first-participation">
            <summary>
              <CalendarDays aria-hidden="true" />
              참가할 모임 찾기
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              지역, 일정, 참가비로 모임을 찾으세요. 처음이라면 혼자 참가할 수 있는지, 활동 강도와
              준비물은 어떤지 확인하세요.
            </p>
            <p>
              사전 결제가 없는 번개도 식비나 장소 이용료가 들 수 있습니다. 참가 요청 후 담당자가
              승인하면 공지방에 들어갈 수 있습니다.
            </p>
            <div className="safety-links">
              <Link href="/?kind=모집&meetupType=event">이벤트 찾기</Link>
              <Link href="/lightning">번개 모임</Link>
              <Link href="/map">이벤트 맵</Link>
            </div>
          </HelpSection>
          <details>
            <summary>
              <Megaphone aria-hidden="true" />
              참가 신청과 공지방
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              프로필을 확인하고 행사 질문에 답해 신청하세요. 외부 신청은 해당 플랫폼에서 결제한 뒤
              담당자 확인이나 연동 승인을 받아야 확정됩니다.
            </p>
            <p>
              참가가 확정되면 공지방에서 공지와 참가자 목록을 볼 수 있습니다. 메시지는 담당자만
              보냅니다.
            </p>
            <Link href="/participation">내 참가 현황과 공지방</Link>
          </details>
          <details>
            <summary>
              <ClipboardList aria-hidden="true" />
              모임 열기
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>아카이브에서 진행 자료를 찾고 행사 템플릿에 장소, 일정, 참가비를 입력하세요.</p>
            <div className="safety-links">
              <Link href="/archive">아카이브</Link>
              <Link href="/management">내 행사 관리</Link>
              <Link href="/hosting-guide">4주 운영 가이드</Link>
            </div>
          </details>
          <details>
            <summary>
              <Users aria-hidden="true" />
              플레이어와 크루 찾기
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>관심사와 참가 경험을 살펴보고 크루에 가입하거나 새 팀을 만드세요.</p>
            <Link href="/players">플레이어와 크루 둘러보기</Link>
          </details>
          <HelpSection id="handling">
            <summary>
              <ShieldCheck aria-hidden="true" />
              신고와 차단
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              글, 댓글, 장소, 플레이어 화면에서 신고하세요. 차단은 내 게시판에 적용되며 참가한
              행사의 필수 공지는 계속 받습니다.
            </p>
            <p>
              접수는 검토 시작이나 답변 시각을 보장하지 않습니다. 추가 설명이 필요하면 문의 번호와
              근거를 보내주세요.
            </p>
            <div className="safety-links">
              <Link href="/settings/account">계정 및 안전 설정</Link>
              <Link href="/policies/community">커뮤니티 이용규칙</Link>
              <Link href="/policies/refunds">취소 및 환불 안내</Link>
            </div>
          </HelpSection>
        </section>
        <section className="guide-faq">
          <h2>자주 묻는 질문</h2>
          <details>
            <summary>
              행사 담당자와 연락이 닿지 않아요.
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              참가 현황과 공지방에 변경 공지가 있는지 확인하세요. 행사가 중단되거나 연락이 닿지
              않으면 ‘행사·일정’에 행사 링크, 발생 시각, 연락 시도와 필요한 도움을 적어주세요.
              운영팀은 상시 현장 대응을 제공하지 않습니다.
            </p>
            <Link href="/support">도움 요청하기</Link>
          </details>
          <HelpSection id="record-correction">
            <summary>
              참가 기록이나 평가를 정정하려면 어떻게 하나요?
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              ‘계정·이의신청’에 행사 링크, 참가 날짜, 현재 기록, 정정할 내용과 근거를 보내주세요.
              다른 참가자의 연락처는 공개 글에 올리지 마세요.
            </p>
            <Link href="/support/inbox">정정 문의하기</Link>
          </HelpSection>
          <details>
            <summary>
              결제했는데 공지방에 들어갈 수 없어요.
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              참가 현황에서 승인 상태를 확인하고 외부 결제 확인 요청을 제출해주세요. 해결되지 않으면
              행사 이름과 외부 플랫폼 주문번호로 문의하세요. 카드 정보는 보내지 마세요.
            </p>
          </details>
          <details>
            <summary>
              푸시 알림이 오지 않아요.
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              내 정보의 알림 설정에서 이 기기를 연결해주세요. iPhone에서는 홈 화면에 앱으로 추가한
              뒤 실행해야 합니다. 알림 권한을 거부했다면 기기의 알림 설정도 확인해주세요.
            </p>
          </details>
          <details>
            <summary>
              노쇼 기록이나 이용 제한에 이의가 있어요.
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              노쇼 기록은 행사 이름과 정정할 내용을 적어 문의하세요. 이용 제한은 내 조치 내역에서
              사유를 확인하고 이의신청을 제출하세요.
            </p>
            <Link href="/settings/appeals">내 조치 및 이의신청</Link>
          </details>
          <details>
            <summary>
              회원 탈퇴는 어떻게 하나요?
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>
              진행 중인 신청, 환불, 모집을 정리한 후 계정 및 안전 설정에서 탈퇴할 수 있어요. 남기고
              싶지 않은 글과 댓글은 먼저 삭제해주세요.
            </p>
          </details>
        </section>
      </div>
    </ParticipationShell>
  );
}

export function generateMetadata() {
  return publicPageMetadata("/help");
}
