"use client";
import review from "./community-review.module.css";
import { Handshake, ArrowLeft } from "lucide-react";
import { loginHref } from "@/domain/login-return";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MemberSwitch } from "./member-choice";
import { ParticipationShell } from "./participation-shell";
import { CATEGORIES } from "@/domain/categories";
import { crewInputSchema, type CrewDetail } from "@/domain/crew";
import { appRequest } from "@/lib/api-client";
export function CrewCreateForm({ canWrite }: { canWrite: boolean }) {
  const router = useRouter(),
    gate = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [recruiting, setRecruiting] = useState(true);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (gate.current) return;
    const form = new FormData(event.currentTarget);
    const parsed = crewInputSchema.safeParse({
      name: form.get("name"),
      description: form.get("description"),
      category: form.get("category"),
      region: form.get("region"),
      capacity: Number(form.get("capacity")),
      recruiting,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "입력 내용을 확인해주세요.");
      return;
    }
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      const crew = await appRequest<CrewDetail>("/api/crews", "POST", parsed.data);
      router.push("/crews/" + crew.id);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "크루를 만들지 못했어요.");
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }
  return (
    <ParticipationShell>
      <Link className="crew-back-link" href="/players?tab=crews">
        <ArrowLeft size={15} aria-hidden="true" /> 크루 둘러보기
      </Link>
      <section className="crew-hero">
        <div>
          <h1 className={review.withIcon}>
            <Handshake size={15} aria-hidden="true" /> 크루 만들기
          </h1>
        </div>
      </section>
      {!canWrite ? (
        <section className="crew-panel crew-empty">
          <h2>크루를 만들려면 로그인하세요.</h2>
          <Link className="participation-primary" href={loginHref("/crews/new")}>
            로그인하기
          </Link>
        </section>
      ) : (
        <form className="crew-panel crew-form" onSubmit={submit}>
          <label>
            크루 이름
            <input
              name="name"
              placeholder="크루 이름을 입력하세요"
              minLength={2}
              maxLength={40}
              required
              disabled={busy}
            />
          </label>
          <label>
            크루 소개
            <textarea
              name="description"
              placeholder="크루 활동과 모집 대상을 적어주세요."
              minLength={10}
              maxLength={2000}
              rows={6}
              required
              disabled={busy}
            />
            <small>10~2,000자. 소개는 공개됩니다.</small>
          </label>
          <div className="crew-form-row">
            <label>
              관심 주제
              <select name="category" defaultValue="party" disabled={busy}>
                {CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              주 활동 지역
              <input name="region" placeholder="서울 성수동" maxLength={80} disabled={busy} />
            </label>
            <label>
              최대 인원
              <input
                name="capacity"
                type="number"
                min={2}
                max={100}
                defaultValue={20}
                required
                disabled={busy}
              />
            </label>
          </div>
          <MemberSwitch
            label="새 멤버 모집"
            title="새 멤버 모집"
            hint="끄면 가입 신청을 받지 않아요."
            checked={recruiting}
            disabled={busy}
            onChange={setRecruiting}
          />
          <p className="crew-form-note">
            만든 사람은 리더가 됩니다. 멤버 닉네임과 프로필 아이콘은 공개되며 연락처는 공개되지
            않아요.
          </p>
          {error && (
            <p role="alert" className="crew-alert">
              {error}
            </p>
          )}
          <div className="crew-form-actions">
            <Link className="participation-secondary" href="/players?tab=crews">
              취소
            </Link>
            <button className="participation-primary" disabled={busy}>
              {busy ? "만드는 중…" : "크루 만들기"}
            </button>
          </div>
        </form>
      )}
    </ParticipationShell>
  );
}
