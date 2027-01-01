"use client";
import { useState, type ReactNode } from "react";
import { getProfileAvatar } from "@/domain/profile-avatars";
import { cn } from "@/lib/utils";
import { Flag, Heart, Music, Orbit, Smile, UserRound } from "lucide-react";

const icons = {
  spark: UserRound,
  heart: Heart,
  game: Flag,
  music: Music,
  planet: Orbit,
  smile: Smile,
};

export function AvatarSymbol({ id }: { id: keyof typeof icons }) {
  const Icon = icons[id];
  return <Icon size="60%" aria-hidden="true" />;
}

export function MemberAvatar({
  nickname,
  avatar,
  photoSrc = null,
  className,
  fallback,
}: {
  nickname: string;
  avatar: string;
  photoSrc?: string | null;
  className?: string;
  fallback?: ReactNode;
}) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [failedArt, setFailedArt] = useState<string | null>(null);
  const option = getProfileAvatar(avatar);
  const art = "src" in option ? option.src : null;
  const upload = photoSrc && photoSrc !== failedPhoto ? photoSrc : null;
  const source = upload ?? (art !== failedArt ? art : null);
  return (
    <span
      className={cn("member-avatar", className)}
      role="img"
      aria-label={nickname + (upload ? "의 프로필 사진" : "의 프로필 아이콘")}
    >
      {source ? (
        <img
          src={source}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => (upload ? setFailedPhoto(upload) : setFailedArt(source))}
        />
      ) : (
        (fallback ?? <AvatarSymbol id={"src" in option ? "spark" : option.id} />)
      )}
    </span>
  );
}
