import type { Metadata } from "next";
import { ClocktowerStandalone } from "@/components/clocktower-standalone";

export const metadata: Metadata = {
  title: "시계탑 드롭 3D · 룰렛 & 벌칙 추첨기 — Sliper",
  description:
    "로그인 없이 바로 돌리는 3D 골드버그 시계탑 물리 추첨기! 톱니바퀴·시소·뒤집히는 바가지로 벌칙자 뽑기, 점심 메뉴 룰렛, 술값 내기, 순서 정하기를 즐겨보세요.",
};

export default function ClocktowerInstantPage() {
  return <ClocktowerStandalone />;
}
