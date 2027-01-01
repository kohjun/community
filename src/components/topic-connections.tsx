"use client";
import Link from "next/link";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import { TOPICS, topicUrl, topicsForTags } from "@/domain/topics";

export function RelatedTopics({ tags }: { tags: readonly string[] }) {
  const connected = topicsForTags(tags);
  if (!connected.length) return null;
  return (
    <nav className="topic-connection-related" aria-label="관련 주제">
      <span className="topic-connection-label">관련 주제</span>
      <div className="topic-connection-links">
        {connected.map((topic) => (
          <Link
            key={topic.slug}
            href={topicUrl(topic.slug)}
            className="topic-connection-topic-link"
          >
            {topic.title} <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function TopicTagPicker({
  tags,
  onAddTag,
  disabled = false,
  maxTags = 5,
  variant = "post",
}: {
  tags: readonly string[];
  onAddTag: (tag: string) => void;
  disabled?: boolean;
  maxTags?: number;
  variant?: "post" | "archive";
}) {
  const archive = variant === "archive";
  const connected = topicsForTags(tags);
  const selected = new Set(connected.map((topic) => topic.slug));
  const count = tags.filter((tag) => tag.trim()).length;
  const full = count >= maxTags;
  return (
    <section
      className={archive ? "marketplace-section" : "topic-connection-picker"}
      aria-label={archive ? "관련 주제" : "주제 연결"}
    >
      <div className="topic-connection-picker-heading">
        {archive ? (
          <h2>관련 주제</h2>
        ) : (
          <span className="topic-connection-label">
            주제 연결 <small>선택</small>
          </span>
        )}
        <span className="topic-connection-limit">
          {count}/{maxTags}개 태그
        </span>
      </div>
      <p className="topic-connection-description">
        {archive
          ? "태그를 추가하면 해당 주제에서 자료를 찾을 수 있어요."
          : "주제를 선택하면 관련 태그가 추가돼요."}
      </p>
      <div className="topic-connection-choices">
        {TOPICS.map((topic) => {
          const checked = selected.has(topic.slug);
          return (
            <button
              key={topic.slug}
              type="button"
              className="topic-connection-choice"
              aria-pressed={checked}
              disabled={disabled || full || checked}
              onClick={() => onAddTag(topic.aliases[0])}
            >
              {checked ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Plus size={14} aria-hidden="true" />
              )}
              {topic.title}
              {checked && <span className="topic-connection-selected-label">연결됨</span>}
            </button>
          );
        })}
      </div>
      <p className="topic-connection-preview" aria-live="polite">
        {connected.length
          ? "연결될 주제: " + connected.map((topic) => topic.title).join(", ")
          : "연결된 주제가 없어요."}
      </p>
      {full && (
        <p className="topic-connection-description">
          태그는 최대 {maxTags}개까지 사용할 수 있어요. 새 주제를 연결하려면 태그를 하나 지워주세요.
        </p>
      )}
    </section>
  );
}
