import { Megaphone } from "lucide-react";
import { LoginLink } from "./login-link";
import { AdSlot } from "./ad-slot";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import type { SiteNavigationOverride } from "@/domain/navigation";
export function ParticipationShell({
  children,
  advertising = true,
  wide = false,
  activeSection,
}: {
  children: React.ReactNode;
  advertising?: boolean;
  wide?: boolean;
  activeSection?: SiteNavigationOverride;
}) {
  return (
    <>
      <a className="skip-link" href="#participation-content">
        본문으로 바로가기
      </a>
      <SiteHeader {...(activeSection ? { activeSection } : {})} />
      <main
        className={wide ? "participation-page participation-page--wide" : "participation-page"}
        id="participation-content"
        tabIndex={-1}
      >
        {children}
        {/* Below the content so each page opens with its own title, not a banner. */}
        {advertising && <AdSlot compact />}
      </main>
      <SiteFooter />
    </>
  );
}
export function ParticipationLogin() {
  return (
    <ParticipationShell>
      <section className="participation-card participation-empty">
        <Megaphone size={34} aria-hidden="true" />
        <h1>로그인이 필요합니다</h1>
        <p>로그인하면 참가 신청과 공지방을 확인할 수 있습니다.</p>
        <LoginLink className="participation-primary">로그인하기</LoginLink>
      </section>
    </ParticipationShell>
  );
}
