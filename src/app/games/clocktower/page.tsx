import type { Metadata } from "next";
import { ClocktowerStandalone } from "@/components/clocktower-standalone";
import { CLOCKTOWER_TITLE } from "@/domain/game-catalog";

export const metadata: Metadata = {
  title: `${CLOCKTOWER_TITLE} · 룰렛 & 벌칙 추첨기 — Sliper`,
  description:
    "로그인 없이 돌리는 구슬 추첨기. 톱니바퀴·시소·뒤집히는 바가지를 지나는 구슬로 벌칙자와 점심 메뉴를 뽑거나 순서를 정해 보세요.",
};

export default function ClocktowerInstantPage() {
  return <ClocktowerStandalone />;
}
