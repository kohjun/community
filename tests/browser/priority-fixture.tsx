import { useState } from "react";
import { createRoot } from "react-dom/client";
import { EventApplication } from "../../src/components/event-application";
import { WriteDialog } from "../../src/components/write-dialog";
import { LoginLink } from "../../src/components/login-link";
import { CommunityPostRow } from "../../src/components/community-post-row";
import type { CommunityPost } from "../../src/domain/community";
import "../../src/app/interface.css";
import type { EventOverview } from "../../src/domain/participation";
const event: EventOverview = {
  postId: "11111111-1111-4111-8111-111111111111",
  title: "브라우저 검증 번개",
  location: "테스트 장소",
  eventDate: null,
  externalUrl: null,
  isOwner: false,
  canManage: false,
  publicProfileId: null,
  canApply: true,
  applicantProfile: { nickname: "검증회원", phoneNumber: "01000000000", ready: true },
  application: null,
  config: {
    open: true,
    capacity: 1,
    occupied: 1,
    amountKRW: 0,
    approvalMode: "manual",
    startsAt: null,
    endsAt: null,
    refundPolicy: "sliper-v1",
    questions: [],
    questionnaireVersion: "",
    meetupType: "lightning",
  },
};
function RowFixture() {
  const [action, setAction] = useState("");
  const post: CommunityPost = {
    id: event.postId,
    category: "party",
    kind: "이야기",
    title: "목록 클릭 검증",
    excerpt: "목록 미리보기",
    body: "본문",
    author: "검증회원",
    authorPublicId: event.postId,
    anonymous: false,
    time: "방금",
    createdAt: "2026-10-05T00:00:00.000Z",
    updatedAt: "2026-10-05T00:00:00.000Z",
    likes: 0,
    views: 0,
    comments: 0,
    images: [],
    applicationUrl: null,
    eventFee: null,
    contactInfo: null,
    topic: null,
    tags: ["모임"],
    poll: null,
    featured: false,
    sample: false,
    isMine: false,
    isLiked: false,
    isBookmarked: false,
  };
  return (
    <>
      <CommunityPostRow
        post={post}
        busy={false}
        canWrite
        onOpen={() => setAction("open")}
        onLike={() => setAction("like")}
        onSave={() => setAction("save")}
        onTag={setAction}
      />
      <output>{action}</output>
    </>
  );
}
function Fixture() {
  const [open, setOpen] = useState(false);
  const scenario = new URLSearchParams(location.search).get("scenario");
  if (scenario === "row") return <RowFixture />;
  if (scenario === "login") return <LoginLink>로그인 후 계속</LoginLink>;
  if (scenario === "draft" || scenario === "recruit")
    return (
      <>
        <button onClick={() => setOpen(true)}>글쓰기 열기</button>
        {open && (
          <WriteDialog
            open={open}
            onOpenChange={setOpen}
            initialCategory="party"
            initialKind={scenario === "recruit" ? "모집" : "이야기"}
            post={null}
            upload={async () => {
              throw Error("Uploads disabled in fixture");
            }}
            onPublish={async () => false}
          />
        )}
      </>
    );
  return <EventApplication initial={event} paymentMode="unavailable" />;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
