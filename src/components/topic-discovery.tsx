"use client";
import { loginHref } from "@/domain/login-return";
import { TopicStarter } from "./topic-starter";
import { useAdSenseContentGuard } from "./adsense-provider";
import Link from "next/link";
import { formatDate, formatDateTime, formatNumber } from "@/lib/ui-format";
import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, CalendarDays, Heart, MapPin, MessageCircle } from "lucide-react";
import { ParticipationShell } from "./participation-shell";
import { PostAuthorName } from "./post-author-name";
import {
  TOPICS,
  topicAliases,
  topicUrl,
  topicCreationUrl,
  topicSectionFromHash,
  type TopicDetail,
  type TopicSection,
  type TopicPostSummary,
} from "@/domain/topics";
import { DISCUSSION_LABELS } from "@/domain/discussions";

const sections = [
  { id: "stories", key: "storiesPage", label: "이야기", icon: MessageCircle },
  { id: "recruitment", key: "recruitmentPage", label: "모임", icon: CalendarDays },
  { id: "library", key: "libraryPage", label: "진행 자료", icon: BookOpen },
] as const;
type SectionId = (typeof sections)[number]["id"];
function Pagination({
  data,
  section,
  page,
}: {
  data: TopicDetail;
  section: (typeof sections)[number];
  page: TopicSection<unknown>;
}) {
  if (page.pageCount < 2) return null;
  const start = Math.max(1, Math.min(page.page - 2, page.pageCount - 4));
  const pages = Array.from({ length: Math.min(5, page.pageCount) }, (_, index) => start + index);
  const href = (value: number) =>
    topicUrl(data.topic.slug, { ...data.query, [section.key]: value }, section.id);
  return (
    <nav className="topics-pagination" aria-label={section.label + " 페이지"}>
      {page.page > 1 && <Link href={href(page.page - 1)}>이전</Link>}
      {pages.map((number) => (
        <Link
          key={number}
          href={href(number)}
          aria-current={number === page.page ? "page" : undefined}
        >
          {number}
        </Link>
      ))}
      {page.page < page.pageCount && <Link href={href(page.page + 1)}>다음</Link>}
      <span>
        {page.page} / {page.pageCount}
      </span>
    </nav>
  );
}
function PostRow({ post }: { post: TopicPostSummary }) {
  return (
    <article className="topics-post-row ui-row">
      <div className="topics-row-heading">
        <h3>
          <Link href={post.href} className="topics-post-title ui-row-link">
            {post.title}
          </Link>
        </h3>
        <span className="topics-type">
          {post.kind === "모집"
            ? post.eventAvailable
              ? "모집 중"
              : "모집 종료"
            : post.discussionType
              ? DISCUSSION_LABELS[post.discussionType]
              : post.kind}
        </span>
        {post.spoiler && <span className="topics-spoiler">스포일러 주의</span>}
      </div>
      <p className="topics-excerpt">{post.excerpt}</p>
      <div className="topics-meta">
        <PostAuthorName post={post} />
        <span>{formatDate(post.createdAt)}</span>
        {post.location && (
          <span>
            <MapPin size={13} aria-hidden="true" />
            {post.location}
          </span>
        )}
        {post.eventStartsAt && (
          <span>
            <CalendarDays size={13} aria-hidden="true" />
            {formatDateTime(post.eventStartsAt)}
          </span>
        )}
        {post.eventAmountKRW !== null && (
          <span>
            {post.eventAmountKRW ? formatNumber(post.eventAmountKRW) + "원" : "사전 결제 없음"}
          </span>
        )}
        <span>
          <Heart size={13} aria-hidden="true" />
          {post.likes}
        </span>
        <span>
          <MessageCircle size={13} aria-hidden="true" />
          {post.comments}
        </span>
      </div>
    </article>
  );
}
export function TopicDetailView({
  data,
  invalidQuery,
}: {
  data: TopicDetail;
  invalidQuery: boolean;
}) {
  const [active, setActive] = useState<SectionId>("stories");
  useEffect(() => {
    const restore = () => {
      setActive(topicSectionFromHash(window.location.hash));
    };
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, [
    data.topic.slug,
    data.query.focus,
    data.query.storiesPage,
    data.query.recruitmentPage,
    data.query.libraryPage,
  ]);
  function select(value: SectionId) {
    setActive(value);
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search + "#" + value,
    );
  }
  const advertisingBlocked = data[active].total === 0 || data.query.focus === "interests";
  useAdSenseContentGuard(advertisingBlocked);
  const current = sections.find((section) => section.id === active)!;
  return (
    <ParticipationShell advertising={!advertisingBlocked}>
      <Link className="topics-back" href="/search#topics">
        <ArrowLeft size={15} aria-hidden="true" /> 주제 탐색
      </Link>
      <section className="marketplace-hero topics-hero">
        <div>
          <h1>{data.topic.title}</h1>
          <p>{data.topic.description}</p>
        </div>
      </section>
      <nav
        className="topics-topic-nav ui-segments"
        data-segment-layout="grid"
        aria-label="탐색 주제"
      >
        {TOPICS.map((topic) => (
          <Link
            key={topic.slug}
            href={topicUrl(topic.slug, { focus: data.query.focus }, active)}
            aria-current={topic.slug === data.topic.slug ? "page" : undefined}
          >
            {topic.title}
          </Link>
        ))}
      </nav>
      <TopicStarter topic={data.topic} />
      <div className="topics-focus">
        <nav className="ui-segments" data-segment-size="content" aria-label="관심 피드">
          <Link
            href={topicUrl(data.topic.slug, {}, active)}
            aria-current={data.query.focus === "all" ? "page" : undefined}
          >
            전체 보기
          </Link>
          <Link
            href={topicUrl(data.topic.slug, { focus: "interests" }, active)}
            aria-current={data.query.focus === "interests" ? "page" : undefined}
          >
            <Heart size={14} aria-hidden="true" />내 관심 글
          </Link>
        </nav>
        <Link href="/notifications">관심사 설정</Link>
      </div>
      {invalidQuery && (
        <p className="topics-guide" role="status">
          검색 조건을 확인할 수 없어 첫 페이지를 보여드려요.
        </p>
      )}
      {data.interestFeed === "login" && (
        <p className="topics-guide">
          로그인하면 구독한 분야와 호스트의 글을 모아볼 수 있어요. 지금은 이 주제의 전체 글을
          보여드려요.{" "}
          <Link href={loginHref(topicUrl(data.topic.slug, { focus: "interests" }, active))}>
            로그인
          </Link>
        </p>
      )}
      {data.interestFeed === "setup" && (
        <p className="topics-guide">
          관심사나 호스트를 구독하면 나에게 맞는 글이 보여요. 지금은 이 주제의 전체 글을 보여드려요.{" "}
          <Link href="/notifications">관심사 선택</Link>
        </p>
      )}
      {data.interestFeed === "personalized" && (
        <p className="topics-feed-note">
          이야기와 모임은 구독한 관심사와 호스트 기준으로, 진행 자료는 이 주제의 전체 자료를
          보여드려요.
        </p>
      )}
      <div className="topics-section-tabs ui-segments" role="tablist" aria-label="주제별 콘텐츠">
        {sections.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            key={id}
            role="tab"
            aria-selected={active === id}
            aria-controls={id}
            id={"topic-tab-" + id}
            tabIndex={active === id ? 0 : -1}
            onKeyDown={(event) => {
              const index = sections.findIndex((section) => section.id === id);
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % sections.length
                  : event.key === "ArrowLeft"
                    ? (index + sections.length - 1) % sections.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? sections.length - 1
                        : null;
              if (next === null) return;
              event.preventDefault();
              const section = sections[next]!;
              select(section.id);
              document.getElementById("topic-tab-" + section.id)?.focus();
            }}
            onClick={() => select(id)}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
            <span>{formatNumber(data[id].total)}</span>
          </button>
        ))}
      </div>
      {sections.map((section) => (
        <section
          role="tabpanel"
          tabIndex={0}
          key={section.id}
          id={section.id}
          aria-labelledby={"topic-tab-" + section.id}
          hidden={active !== section.id}
          className="topics-panel"
        >
          <div className="topics-section-title">
            <h2>{section.label}</h2>
            <div className="topics-section-actions">
              {data[section.id].total > 1 && <span>최신순</span>}
              <Link href={topicCreationUrl(data.topic.slug, section.id)}>
                {section.id === "library"
                  ? "자료 올리기"
                  : section.id === "recruitment"
                    ? "모임 열기"
                    : "이야기 쓰기"}{" "}
              </Link>
            </div>
          </div>
          {section.id === "library" ? (
            <div className="topics-library-list">
              {data.library.items.map((entry) => (
                <Link key={entry.id} href={entry.href} className="topics-library-card">
                  <h3>{entry.title}</h3>
                  <div className="topics-row-heading">
                    <span className="topics-type">
                      {entry.kind === "template" ? "이벤트 템플릿" : "룰북"}
                    </span>
                    <span className="topics-price">
                      {entry.priceKRW ? formatNumber(entry.priceKRW) + "원" : "무료 자료"}
                    </span>
                  </div>
                  <p>{entry.summary}</p>
                  <small>
                    {entry.author} {formatDate(entry.createdAt)}
                  </small>
                </Link>
              ))}
            </div>
          ) : (
            data[section.id].items.map((post) => <PostRow key={post.id} post={post} />)
          )}
          {!data[section.id].total && (
            <div className="topics-empty">
              <strong>
                아직 연결된{" "}
                {section.label === "모임"
                  ? "모임이"
                  : section.label === "진행 자료"
                    ? "자료가"
                    : "이야기가"}{" "}
                없어요
              </strong>
            </div>
          )}
          {data[section.id].limited && (
            <p className="topics-feed-note">
              최근 {data[section.id].pageSize * data[section.id].pageCount}개까지 볼 수 있어요.
            </p>
          )}
          <Pagination data={data} section={section} page={data[section.id]} />
        </section>
      ))}
      <aside className="topics-guide">
        <strong>이 주제에 글과 자료를 연결하려면</strong>
        <p>
          작성할 때 아래 태그 중 하나를 붙여주세요. 여러 태그를 붙여도 같은 콘텐츠는 한 번만 보여요.
        </p>
        <div className="topics-tags">
          {topicAliases(data.topic).map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </div>
        <p>
          스포일러가 표시된 글은 태그로 연결하지 않아요. 유료 자료와 참가자 전용 기록은 원래의 열람
          권한을 따라요.
        </p>
      </aside>
      <span className="sr-only">현재 선택: {current.label}</span>
    </ParticipationShell>
  );
}
