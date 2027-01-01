import type { Metadata } from "next";
import { ClocktowerStandalone } from "@/components/clocktower-standalone";
import { CLOCKTOWER_TITLE } from "@/domain/game-catalog";

export const metadata: Metadata = {
  title: CLOCKTOWER_TITLE,
  description: "구슬의 도착 순서로 당첨자나 순서를 정해요. 로그인 없이 사용할 수 있어요.",
};

export default function ClocktowerInstantPage() {
  return <ClocktowerStandalone />;
}
