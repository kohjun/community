"use client";
import Link from "next/link";
import { MEETUP_TYPE_LABELS } from "@/domain/meetup-types";
import { formatNumber } from "@/lib/ui-format";
import { useState, useRef } from "react";
import { appRequest } from "@/lib/api-client";
import { CATEGORIES } from "@/domain/categories";
import { savedSearchSchema, type SavedSearchView } from "@/domain/community-growth";
import { EventOptions } from "./event-options";

const frequencies = [
  ["daily", "하루 한 번"],
  ["instant", "새 모집마다"],
  ["off", "알림 끄기"],
] as const;

export function SavedSearches({ initial }: { initial: SavedSearchView[] }) {
  const [items, setItems] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const gate = useRef(false);
  async function work(fn: () => Promise<SavedSearchView[]>) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      setItems(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : "모집 알림 설정을 저장하지 못했어요.");
    } finally {
      setBusy(false);
      gate.current = false;
    }
  }
  return (
    <>
      <header className="participation-heading">
        <h1>모집 알림 설정</h1>
        <p>새 모집은 알림함에서 확인하세요. 푸시 알림은 내 알림 설정을 따릅니다.</p>
      </header>
      <section className="maturity-panel saved-search-form">
        <h2>검색 조건</h2>
        <form
          className="growth-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = savedSearchSchema.safeParse({
              name: f.get("name"),
              category: f.get("category") || null,
              region: f.get("region"),
              keyword: f.get("keyword"),
              meetupType: f.get("meetupType"),
              maxPrice: f.get("price") === "" ? null : Number(f.get("price")),
              beginnerOnly: f.has("beginner"),
              soloOnly: f.has("solo"),
              frequency: f.get("frequency"),
            });
            if (!v.success) {
              const field = v.error.issues[0]?.path[0];
              setError(
                field === "name"
                  ? "조건 이름을 입력해주세요."
                  : field === "maxPrice"
                    ? "최대 사전 참가비를 0원부터 10,000,000원 사이의 정수로 입력해주세요."
                    : "검색 조건과 알림 빈도를 확인해주세요.",
              );
              return;
            }
            void work(() => appRequest("/api/growth/saved", "POST", v.data));
          }}
        >
          <label>
            조건 이름
            <input name="name" required maxLength={50} placeholder="서울에서 혼자 가는 추리 모임" />
          </label>
          <label>
            지역
            <input name="region" maxLength={60} placeholder="예: 서울, 수원" />
          </label>
          <label>
            카테고리
            <select name="category">
              <option value="">전체</option>
              {CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            검색어
            <input name="keyword" maxLength={60} placeholder="모집 제목 또는 태그" />
          </label>
          <EventOptions
            label="모임 종류"
            name="meetupType"
            value="all"
            options={
              [
                ["all", "전체"],
                ["lightning", MEETUP_TYPE_LABELS.lightning],
                ["event", MEETUP_TYPE_LABELS.event],
              ] as const
            }
          />
          <label>
            최대 사전 참가비
            <input name="price" type="number" min={0} max={10000000} placeholder="제한 없음" />
          </label>
          <label>
            <input name="beginner" type="checkbox" />
            초보 환영 안내가 있는 모임
          </label>
          <label>
            <input name="solo" type="checkbox" />
            혼자 참가 가능 안내가 있는 모임
          </label>
          <div className="growth-wide">
            <EventOptions label="알림 빈도" name="frequency" options={frequencies} value="daily" />
          </div>
          <p className="form-note">
            저장 후 새로 등록된 모집부터 알려드려요. 하루 한 번은 조건별 최대 1회이며, 같은 모집은
            중복 안내하지 않아요. 현장 정산 비용은 참가비 상한에 포함되지 않아요.
          </p>
          <button disabled={busy} className="participation-primary">
            조건 저장
          </button>
        </form>
      </section>
      {error && (
        <p className="participation-error" role="alert">
          {error}
        </p>
      )}
      <div className="growth-list saved-searches">
        {items.map((item) => {
          const { id, createdAt, ...settings } = item;
          return (
            <article className="maturity-panel ui-row saved-search-row" key={id}>
              <h2>
                <Link className="ui-row-link" href={"/discover/saved/" + id}>
                  {item.name}
                </Link>
              </h2>
              <p className="event-meta">
                <span>{item.region || "모든 지역"}</span>
                <span>{item.keyword || "검색어 제한 없음"}</span>
                <span>
                  {item.maxPrice === null
                    ? "참가비 제한 없음"
                    : formatNumber(item.maxPrice) + "원 이하"}
                </span>
              </p>
              <div className="ui-row-action">
                <EventOptions
                  label="알림 빈도"
                  options={frequencies}
                  disabled={busy}
                  value={item.frequency}
                  onChange={(frequency) =>
                    void work(() =>
                      appRequest("/api/growth/saved/" + id, "PUT", { ...settings, frequency }),
                    )
                  }
                />
              </div>
              <div className="maturity-actions saved-search-delete">
                <button
                  disabled={busy}
                  onClick={() => void work(() => appRequest("/api/growth/saved/" + id, "DELETE"))}
                >
                  조건 삭제
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {!items.length && <p>저장한 조건이 없어요.</p>}
    </>
  );
}
