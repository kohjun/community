"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home,
  Compass,
  UserRound,
  ChevronRight,
  Zap,
  BookOpen,
  MessageCircle,
  MapPin,
  Heart,
  Gamepad2,
  CalendarDays,
  Handshake,
  Lightbulb,
  Plus,
  Search,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { RecruitmentTypeDialog } from "./recruitment-type-dialog";
import { useSession } from "./session-provider";
import { loginHref } from "@/domain/login-return";
import { mobileNavigationHidden, mobileSection } from "@/domain/mobile-navigation";
import {
  EVENT_COMPOSE_HREF,
  EVENT_RECRUITMENTS_HREF,
  LIGHTNING_COMPOSE_HREF,
  MEETUP_TYPE_LABELS,
} from "@/domain/meetup-types";
import { requestInPlaceCompose } from "@/lib/recruit-compose-events";

const groups = [
  {
    title: "플레이",
    links: [
      { href: "/lightning", label: MEETUP_TYPE_LABELS.lightning, icon: Zap },
      { href: EVENT_RECRUITMENTS_HREF, label: MEETUP_TYPE_LABELS.event, icon: CalendarDays },
      { href: "/map", label: "이벤트 맵", icon: MapPin },
      { href: "/games", label: "웹 게임", icon: Gamepad2 },
    ],
  },
  {
    title: "커뮤니티",
    links: [
      { href: "/stories", label: "이야기", icon: MessageCircle },
      { href: "/players", label: "플레이어·크루", icon: Handshake },
      { href: "/ideas", label: "모임 제안", icon: Heart },
    ],
  },
  {
    title: "호스트",
    links: [
      { href: "/archive?kind=template", label: "템플릿", icon: BookOpen },
      { href: "/hosting-guide", label: "호스트 가이드", icon: Lightbulb },
    ],
  },
];

export function MobileNavigation() {
  const path = usePathname() ?? "/",
    query = useSearchParams(),
    router = useRouter(),
    { session, ready } = useSession(),
    [open, setOpen] = useState(false),
    [recruitOpen, setRecruitOpen] = useState(false),
    active = mobileSection(path, query);

  useEffect(() => {
    setOpen(false);
    setRecruitOpen(false);
  }, [path]);

  if (mobileNavigationHidden(path)) return null;

  function chooseEventRecruitment() {
    setRecruitOpen(false);
    if (ready && !session?.authenticated) {
      router.push(loginHref(EVENT_COMPOSE_HREF));
      return;
    }
    if (!requestInPlaceCompose("event")) {
      router.push(EVENT_COMPOSE_HREF);
    }
  }

  function chooseLightningRecruitment() {
    setRecruitOpen(false);
    if (ready && !session?.authenticated) {
      router.push(loginHref(LIGHTNING_COMPOSE_HREF));
      return;
    }
    if (!requestInPlaceCompose("lightning")) {
      router.push(LIGHTNING_COMPOSE_HREF);
    }
  }

  return (
    <>
      <nav className="mobile-app-nav" aria-label="모바일 메뉴">
        <Link href="/" aria-current={active === "home" ? "page" : undefined}>
          <Home size={22} />
          <span>홈</span>
        </Link>
        <Link
          href={EVENT_RECRUITMENTS_HREF}
          aria-current={active === "meetups" ? "page" : undefined}
        >
          <CalendarDays size={22} />
          <span>{MEETUP_TYPE_LABELS.event}</span>
        </Link>
        <button
          type="button"
          aria-label="탐색 메뉴 열기"
          aria-expanded={open}
          aria-haspopup="dialog"
          data-active={active === "explore" || open}
          onClick={() => setOpen(true)}
        >
          <Compass size={23} />
          <span>탐색</span>
        </button>
        <button
          type="button"
          className="mobile-app-create"
          aria-label="모집글 올리기"
          aria-expanded={recruitOpen}
          aria-haspopup="dialog"
          data-active={recruitOpen}
          onClick={() => setRecruitOpen(true)}
        >
          <span className="mobile-app-create__icon" aria-hidden="true">
            <Plus size={17} strokeWidth={2.75} />
          </span>
          <span>모집</span>
        </button>
        <Link href="/mypage" aria-current={active === "my" ? "page" : undefined}>
          <UserRound size={22} />
          <span>마이</span>
        </Link>
      </nav>
      <RecruitmentTypeDialog
        open={recruitOpen}
        onOpenChange={setRecruitOpen}
        onEvent={chooseEventRecruitment}
        onLightning={chooseLightningRecruitment}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="mobile-explore-sheet sl-explore">
          <div className="mobile-sheet-handle" aria-hidden="true" />
          <header>
            <DialogTitle>둘러보기</DialogTitle>
            <DialogDescription>찾는 곳을 골라보세요.</DialogDescription>
          </header>
          <div className="mobile-explore-scroll">
            {/* The phone header keeps only notifications, so search lives here and on the home. */}
            <Link href="/search" className="sl-explore__search" onClick={() => setOpen(false)}>
              <Search size={18} aria-hidden="true" />
              <span>모임·이야기 통합 검색</span>
            </Link>
            {groups.map((group) => (
              <section className="sl-explore__group" key={group.title}>
                <h3>{group.title}</h3>
                {group.links.map(({ href, label, icon: Icon }) => (
                  <Link href={href} key={href} onClick={() => setOpen(false)}>
                    <Icon size={18} aria-hidden="true" />
                    <span>{label}</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                ))}
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
