import Link from "next/link";
import { ParticipationShell } from "@/components/participation-shell";
import { OperatorContact } from "@/components/operator-contact";
import { MessagesSquare, CircleHelp } from "lucide-react";
export default function Page() {
  return (
    <ParticipationShell advertising={false}>
      <div className="safety-page policy-content">
        <header className="safety-heading">
          <div>
            <h1>문의와 개인정보 요청</h1>
          </div>
        </header>
        <nav className="detail-directory" aria-label="문의 방법">
          <Link href="/support/inbox">
            <MessagesSquare aria-hidden="true" />
            <span>
              회원 문의<small>문의 작성 및 답변 확인</small>
            </span>
          </Link>
          <Link href="/help">
            <CircleHelp aria-hidden="true" />
            <span>
              이용 안내<small>참가, 결제, 계정 관련 질문</small>
            </span>
          </Link>
        </nav>
        <OperatorContact />
      </div>
    </ParticipationShell>
  );
}
