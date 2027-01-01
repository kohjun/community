import Link from "next/link";
import type { ReactNode } from "react";
import { Handshake, UserRound } from "lucide-react";
import { ParticipationShell } from "./participation-shell";

export function PeopleDirectory({
  tab,
  children,
}: {
  tab: "players" | "crews";
  children: ReactNode;
}) {
  return (
    <ParticipationShell wide>
      <header className="people-directory-header">
        <h1>플레이어와 크루</h1>
      </header>
      <nav className="people-directory-tabs ui-segments" aria-label="플레이어와 크루 탐색">
        <Link href="/players" aria-current={tab === "players" ? "page" : undefined}>
          <UserRound aria-hidden="true" size={18} />
          플레이어 찾기
        </Link>
        <Link href="/players?tab=crews" aria-current={tab === "crews" ? "page" : undefined}>
          <Handshake aria-hidden="true" size={18} />
          크루 찾기
        </Link>
      </nav>
      <div className="people-directory-body">{children}</div>
    </ParticipationShell>
  );
}
