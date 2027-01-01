"use client";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { LoadingSkeleton } from "./ui/loading-skeleton";
import type { CommunitySnapshot, CommunityDetail } from "@/domain/community";
import { useCommunity } from "@/lib/use-community";
import { PostDetailContent } from "./post-detail-content";
import { AdSlot } from "./ad-slot";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { Button } from "./ui/button";

export function PostDetailPage({
  initialState,
  initialDetail,
}: {
  initialState: CommunitySnapshot;
  initialDetail: CommunityDetail;
}) {
  const store = useCommunity(initialState, {}, { initialDetail, detailOnly: true });
  const [unavailable, setUnavailable] = useState(false);
  const post = store.detailPost;
  const displayedPost = post ?? initialDetail.post;
  const eventDetail = displayedPost.kind === "모집" && displayedPost.meetupType !== "lightning";
  const content = post && (
    <PostDetailContent
      key={post.id}
      post={post}
      store={store}
      presentation="page"
      onUnavailable={() => {
        setUnavailable(true);
        store.closePost();
      }}
    />
  );
  return (
    <>
      <a className="skip-link" href="#post-content">
        본문으로 바로가기
      </a>
      <SiteHeader />
      <main
        className={eventDetail ? "participation-page event-post-page" : "post-detail-page"}
        id="post-content"
      >
        {!eventDetail && (
          <div className="post-page-breadcrumb">
            <Link href={initialDetail.post.kind === "모집" ? "/" : "/stories"}>
              <ArrowLeft size={15} aria-hidden="true" />{" "}
              {initialDetail.post.kind === "모집" ? "홈으로" : "이야기 목록"}
            </Link>
          </div>
        )}
        {unavailable ? (
          <section className="post-page-empty">
            <h1>이 글은 더 이상 볼 수 없어요.</h1>
            <p>삭제하거나 차단한 글은 목록에서 숨겨집니다.</p>
            <Link className="participation-secondary" href="/stories">
              이야기 둘러보기
            </Link>
          </section>
        ) : content ? (
          eventDetail ? (
            content
          ) : (
            <article className="post-page-card" aria-label="게시글 상세">
              {content}
            </article>
          )
        ) : store.loadingPost ? (
          <LoadingSkeleton label="게시글 불러오는 중" />
        ) : (
          <section className="post-page-empty">
            <h1>게시글을 불러오지 못했습니다.</h1>
            {store.postError && <p role="alert">{store.postError}</p>}
            <Button onClick={() => store.loadPost(initialDetail.post.id)}>다시 불러오기</Button>
          </section>
        )}
        {store.error && (
          <p className="post-page-feedback" role="alert">
            {store.error}
          </p>
        )}
        <AdSlot compact />
      </main>
      <SiteFooter />
    </>
  );
}
