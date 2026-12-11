"use client";

import { useState } from "react";
import {
  CLOCKTOWER_COURSE_META,
  CLOCKTOWER_COURSE_STYLES,
  CLOCKTOWER_MAX_ENTRIES,
  CLOCKTOWER_PRESETS,
  CLOCKTOWER_WIN_RULE_META,
  CLOCKTOWER_WIN_RULES,
  parseClocktowerEntriesInput,
  type ClocktowerCourseStyle,
  type ClocktowerSettings,
  type ClocktowerWinRule,
} from "@/domain/clocktower-game";
import styles from "./snap-pang-settings-fields.module.css";

export function ClocktowerSettingsFields({
  value,
  disabled = false,
  onChange,
}: {
  value: ClocktowerSettings;
  disabled?: boolean;
  onChange: (next: Partial<ClocktowerSettings>) => void;
}) {
  const needsPickCount = value.winRule === "top-n" || value.winRule === "bottom-n";
  const [draft, setDraft] = useState<{ raw: string; normalized: string } | null>(null);
  const normalized = value.customEntries.join(", ");
  const entryText = draft?.normalized === normalized ? draft.raw : normalized;

  return (
    <div className={styles.group}>
      <div className={styles.selectGrid}>
        <label>
          당첨 규칙
          <select
            aria-label="시계탑 당첨 규칙"
            value={value.winRule}
            disabled={disabled}
            onChange={(e) => onChange({ winRule: e.target.value as ClocktowerWinRule })}
          >
            {CLOCKTOWER_WIN_RULES.map((rule) => (
              <option key={rule} value={rule}>
                {CLOCKTOWER_WIN_RULE_META[rule].label}
              </option>
            ))}
          </select>
        </label>

        {needsPickCount && (
          <label>
            선정 인원(개수)
            <select
              aria-label="시계탑 선정 개수"
              value={value.pickCount}
              disabled={disabled}
              onChange={(e) => onChange({ pickCount: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n}명(개)
                </option>
              ))}
            </select>
          </label>
        )}

        <label>
          코스 스타일
          <select
            aria-label="시계탑 코스 스타일"
            value={value.courseStyle}
            disabled={disabled}
            onChange={(e) => onChange({ courseStyle: e.target.value as ClocktowerCourseStyle })}
          >
            {CLOCKTOWER_COURSE_STYLES.map((style) => (
              <option key={style} value={style}>
                {CLOCKTOWER_COURSE_META[style].label}
              </option>
            ))}
          </select>
        </label>

        <label>
          구슬 대상
          <select
            aria-label="시계탑 구슬 대상"
            value={value.inputMode}
            disabled={disabled}
            onChange={(e) =>
              onChange({
                inputMode: e.target.value as ClocktowerSettings["inputMode"],
                ...(e.target.value === "custom" && value.customEntries.length < 2
                  ? { customEntries: [...CLOCKTOWER_PRESETS[1]!.entries] }
                  : {}),
              })
            }
          >
            <option value="members">입장한 방 멤버 자동 등록</option>
            <option value="custom">룰렛 항목 직접 입력 (벌칙·메뉴)</option>
          </select>
        </label>
      </div>

      {value.inputMode === "custom" && (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {CLOCKTOWER_PRESETS.filter((p) => p.id !== "bet-members").map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setDraft(null);
                  onChange({
                    customEntries: [...preset.entries],
                    winRule: preset.defaultRule,
                  });
                }}
                style={{
                  border: "1px solid #cbd5e1",
                  borderRadius: 999,
                  background: "#f8fafc",
                  padding: "5px 10px",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <label style={{ display: "grid", gap: 4, fontSize: 12.5, fontWeight: 700 }}>
            룰렛 항목 (쉼표 또는 줄바꿈으로 구분 · 앞에서 최대 {CLOCKTOWER_MAX_ENTRIES}개)
            <textarea
              aria-label="시계탑 룰렛 항목"
              disabled={disabled}
              rows={3}
              value={entryText}
              ref={(element) => {
                element?.setCustomValidity(value.customEntries.length < 2 ? "추첨할 항목을 2개 이상 입력해주세요." : "");
              }}
              onChange={(e) => {
                const raw = e.target.value;
                const entries = parseClocktowerEntriesInput(raw);
                setDraft({ raw, normalized: entries.join(", ") });
                onChange({ customEntries: entries });
              }}
              placeholder="예: 김치찌개, 돈까스, 마라탕, 초밥"
              style={{
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                padding: "8px 10px",
                fontSize: 13,
              }}
            />
            <span>{value.customEntries.length}개 등록</span>
          </label>
        </div>
      )}

      <div className={styles.preview} aria-live="polite">
        <strong>{CLOCKTOWER_WIN_RULE_META[value.winRule].label}:</strong>{" "}
        {CLOCKTOWER_WIN_RULE_META[value.winRule].description} ·{" "}
        {CLOCKTOWER_COURSE_META[value.courseStyle].badge}
      </div>
    </div>
  );
}
