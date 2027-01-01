"use client";
import { useEffect } from "react";
import { captureClientException } from "@/lib/analytics-client";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    captureClientException(error, { boundary: "global" });
  }, [error]);

  return (
    <html lang="ko">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          fontFamily: "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
          boxSizing: "border-box",
          background: "#fff",
          color: "#0f172a",
        }}
      >
        <main style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: "1.25rem", marginBottom: "0.5rem" }}>페이지를 열지 못했습니다</h1>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 44,
              padding: "0 18px",
              border: 0,
              borderRadius: 8,
              fontFamily: "inherit",
              background: "#0868cc",
              color: "#ffffff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            다시 불러오기
          </button>
        </main>
      </body>
    </html>
  );
}
