"use client";
import { ArrowRight, Check, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { ProfilePrivateFields } from "./member-choice";
import type { MyProfile } from "@/domain/profile";
import { isProfileReadyForApplication, safeProfileReturnTo } from "@/domain/profile";
import { onboardingInputSchema } from "@/domain/validation";
import { CATEGORIES } from "@/domain/categories";
import { trackEvent } from "@/lib/analytics-client";
import { communityRequest } from "@/lib/api-client";
import { Button } from "./ui/button";
import { ParticipationShell } from "./participation-shell";
import { ProfileAvatarPicker } from "./profile-avatar-picker";

export function ProfileOnboarding({
  initial,
  returnTo = "/mypage",
}: {
  initial: MyProfile;
  returnTo?: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState({
    nickname: initial.nickname,
    phoneNumber: initial.phoneNumber ?? "",
    region: initial.region,
    ageBand: initial.ageBand,
    gender: initial.gender,
    avatar: initial.avatar,
    interests: initial.interests,
    consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gate = useRef(false);
  const mounted = useRef(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);
  const ready = isProfileReadyForApplication(initial);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (gate.current) return;
    const parsed = onboardingInputSchema.safeParse({
      ...draft,
      bio: initial.bio,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "입력한 정보를 확인해주세요.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      await communityRequest<MyProfile>("/me/onboarding", "POST", parsed.data, controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      if (!ready) {
        trackEvent("user_signed_up", {
          method: "onboarding",
          hasInterests: parsed.data.interests.length > 0,
        });
      }
      router.push(safeProfileReturnTo(returnTo));
      router.refresh();
    } catch (cause) {
      if (mounted.current && !controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "기본정보를 저장하지 못했어요.");
    } finally {
      gate.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <ParticipationShell advertising={false}>
      <section className="profile-onboarding" aria-labelledby="onboarding-title">
        <h1 id="onboarding-title">
          <UserRound size={19} aria-hidden="true" /> {ready ? "프로필 수정" : "프로필 등록"}
        </h1>
        <p className="onboarding-subtitle">
          <Check size={14} aria-hidden="true" /> {ready ? "등록된 정보" : "로그인 완료"}{" "}
          <ArrowRight size={13} aria-hidden="true" />{" "}
          {ready
            ? "모임 신청에 쓰는 닉네임과 연락처를 수정하세요."
            : "닉네임과 연락처를 등록하면 모임을 신청할 수 있습니다."}
        </p>
        <form onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy}>
            <div className="onboarding-required-heading">
              <h2>기본정보</h2>
              <span>필수</span>
            </div>
            <label className="onboarding-field" htmlFor="onboarding-nickname">
              닉네임
              <input
                id="onboarding-nickname"
                required
                minLength={2}
                maxLength={24}
                autoComplete="nickname"
                value={draft.nickname}
                onChange={(e) => setDraft((current) => ({ ...current, nickname: e.target.value }))}
              />
              <small>커뮤니티와 행사에서 사용할 이름이에요. 2~24자로 입력해주세요.</small>
            </label>
            <label className="onboarding-field" htmlFor="onboarding-phone">
              휴대폰 번호
              <input
                id="onboarding-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                maxLength={40}
                value={draft.phoneNumber}
                placeholder="010-1234-5678"
                onChange={(e) =>
                  setDraft((current) => ({ ...current, phoneNumber: e.target.value }))
                }
              />
              <small>모임 신청 시 연락처로 사용돼요. 공개 프로필에는 표시되지 않아요.</small>
            </label>
            <p className="onboarding-verification">
              <ShieldCheck size={16} aria-hidden="true" />
              {initial.phoneVerifiedAt && draft.phoneNumber === initial.phoneNumber
                ? "휴대폰 번호 인증 완료"
                : "현재는 번호 형식만 확인해요. 문자 인증은 준비 중입니다."}
            </p>
            <ProfileAvatarPicker
              value={draft.avatar}
              hasPhoto={!!initial.photoSrc}
              onChange={(avatar) => setDraft((current) => ({ ...current, avatar }))}
            />
            <details className="onboarding-optional">
              <summary>
                취향과 활동정보 <span>선택</span>
              </summary>
              <label className="onboarding-field" htmlFor="onboarding-region">
                활동 지역
                <input
                  id="onboarding-region"
                  maxLength={80}
                  value={draft.region}
                  placeholder="서울 성수"
                  onChange={(e) => setDraft((current) => ({ ...current, region: e.target.value }))}
                />
              </label>
              <ProfilePrivateFields
                value={draft}
                onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
              />
              <span className="onboarding-field">관심 있는 콘텐츠</span>
              <div
                className="onboarding-interest-picker"
                role="group"
                aria-label="관심 있는 콘텐츠"
              >
                {CATEGORIES.filter(
                  (category) => !["knowledge", "lab", "crew"].includes(category.slug),
                ).map((category) => (
                  <button
                    key={category.slug}
                    type="button"
                    aria-pressed={draft.interests.includes(category.slug)}
                    className={draft.interests.includes(category.slug) ? "selected" : ""}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        interests: current.interests.includes(category.slug)
                          ? current.interests.filter((slug) => slug !== category.slug)
                          : [...current.interests, category.slug],
                      }))
                    }
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            </details>
            <label className="onboarding-consent">
              <input
                type="checkbox"
                required
                checked={draft.consent}
                onChange={(e) => setDraft((current) => ({ ...current, consent: e.target.checked }))}
              />
              <span>
                이용규칙과 개인정보 안내를 확인하고, 닉네임과 연락처 저장에 동의해요.
                <small>행사 신청 때는 해당 행사 담당자에게 전달할 정보를 별도로 확인해요.</small>
              </span>
            </label>
            {error && (
              <p className="onboarding-error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" className="onboarding-submit">
              {busy ? "저장 중…" : "저장하고 계속하기"} <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </fieldset>
        </form>
        <div className="policy-links">
          <Link href="/policies/community">이용규칙</Link>
          <Link href="/policies/privacy">개인정보 안내</Link>
        </div>
        <Link href="/mypage" className="onboarding-later">
          다음에 입력하기
        </Link>
      </section>
    </ParticipationShell>
  );
}
