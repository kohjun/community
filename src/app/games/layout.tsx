import type { Metadata } from "next";
import { GameAudioBar } from "@/components/game-audio-bar";
import { ParticipationShell } from "@/components/participation-shell";
export const metadata: Metadata = {
  title: "웹게임",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <ParticipationShell wide advertising={false}>
      <GameAudioBar />
      {children}
    </ParticipationShell>
  );
}
