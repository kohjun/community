"use client";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useAdSense } from "./adsense-provider";
import { AdSenseUnit } from "./adsense-unit";
import { useState } from "react";
import { Pause, Play } from "lucide-react";
import type { CategorySlug } from "@/domain/categories";
import { cn } from "@/lib/utils";
import { useCarouselMotion } from "@/lib/use-carousel-motion";

const ads = [
  {
    title: "주말 모임",
    action: "모임 찾기",
    category: "party" as CategorySlug,
    href: "/lightning",
    tone: "blue",
  },
  {
    title: "모임 아이디어",
    action: "연구소 보기",
    category: "lab" as CategorySlug,
    href: "/stories",
    tone: "gray",
  },
  {
    title: "크루 모집",
    action: "크루 찾기",
    category: "crew" as CategorySlug,
    href: "/players?tab=crews",
    tone: "soft",
  },
];
function HouseAdSlot({
  onCategory,
  compact = false,
}: {
  onCategory?: (category: CategorySlug) => void;
  compact?: boolean;
}) {
  const [index, setIndex] = useState(0),
    [paused, setPaused] = useState(false);
  const interaction = useCarouselMotion(
    () => setIndex((current) => (current + 1) % ads.length),
    7000,
    paused,
  );
  const ad = ads[index]!;
  return (
    <section
      className={cn("ad-slot", ad.tone, compact && "ad-slot--compact")}
      data-ad-slot={compact ? "site-inline" : "community-inline"}
      aria-label="광고 배너 공간"
      {...interaction}
    >
      <div className="ad-label">광고 미리보기</div>
      <div className="ad-copy" key={index}>
        <h2>{ad.title}</h2>
        {onCategory ? (
          <button type="button" onClick={() => onCategory(ad.category)}>
            {ad.action} <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <Link href={ad.href}>
            {ad.category === "lab" ? "이야기 둘러보기" : ad.action}{" "}
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
      <div className="ad-controls">
        <div className="carousel-dots">
          {ads.map((_, i) => (
            <button
              key={i}
              aria-label={`${i + 1}번 광고 보기`}
              aria-pressed={index === i}
              className={index === i ? "active" : ""}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
        <span>
          {index + 1} / {ads.length}
        </span>
        <button
          className="carousel-control"
          aria-label={paused ? "광고 자동 전환 재생" : "광고 자동 전환 일시정지"}
          aria-pressed={paused}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? <Play size={13} /> : <Pause size={13} />}
        </button>
      </div>
    </section>
  );
}

export function AdSlot({
  onCategory,
  compact = false,
  disabled = false,
}: {
  onCategory?: (category: CategorySlug) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { config, locationKey } = useAdSense();
  if (disabled) return null;
  if (config.enabled) return <AdSenseUnit key={locationKey} placement="inline" />;
  return <HouseAdSlot {...(onCategory ? { onCategory } : {})} compact={compact} />;
}
