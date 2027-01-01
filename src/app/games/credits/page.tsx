import Link from "next/link";
import styles from "@/components/game-room.module.css";
export const metadata = { title: "단서각 자료 출처" };
export default function Page() {
  return (
    <section className={styles.screen}>
      <div className={styles.roomHeader}>
        <h1>단서각 자료 출처</h1>
        <Link href="/games" className={styles.catalogLink}>
          웹게임 목록
        </Link>
      </div>
      <div className={styles.credits}>
        <section>
          <h2>거리뷰</h2>
          <p>
            단서각 기본 문제는 네이버 지도 API로 거리뷰를 보여줘요. 거리뷰 이미지는 따로 저장하지
            않으며 저작권은 NAVER Corp.에 있어요.
          </p>
          <a
            className={styles.catalogLink}
            href="https://www.ncloud.com/product/applicationService/maps"
            target="_blank"
            rel="noreferrer"
          >
            네이버 지도 API 안내
          </a>
        </section>
        <section>
          <h2>직접 등록한 문제와 사진</h2>
          <p>방장이 직접 낸 문제와 참가자가 올린 사진은 게임 종료 24시간 후 삭제돼요.</p>
        </section>
      </div>
    </section>
  );
}
