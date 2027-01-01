"use client";
import { useEffect } from "react";
import Link from "next/link";
import { captureClientException } from "@/lib/analytics-client";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    captureClientException(error, { boundary: "segment" });
  }, [error]);

  return (
    <main className="error-page">
      <h1>페이지를 불러오지 못했습니다</h1>
      <button type="button" onClick={() => retry()}>
        다시 불러오기
      </button>
      <Link href="/">홈으로 돌아가기</Link>
    </main>
  );
}
