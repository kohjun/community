import Link from "next/link";
const guides = [
  {
    file: "first-meeting-checklist.md",
    title: "첫 모임 체크리스트",
    detail: "모집부터 마무리까지 확인할 항목",
  },
  {
    file: "mc-opening-cues.md",
    title: "진행자 오프닝 큐시트",
    detail: "처음 온 참가자를 위한 10분 안내와 멘트",
  },
  {
    file: "event-retrospective.md",
    title: "다음 회차 회고 양식",
    detail: "참가자 의견과 개선할 점 기록",
  },
];
export function ArchiveStarterKit() {
  return (
    <section className="maturity-panel" aria-labelledby="starter-kit-title">
      <h2 id="starter-kit-title">무료 모임 진행 양식</h2>
      <div className="starter-kit-grid">
        {guides.map((item) => (
          <a className="ui-row" key={item.file} href={"/guides/" + item.file} download>
            <strong>{item.title}</strong>
            <span>{item.detail}</span>
            <small>Markdown 내려받기</small>
          </a>
        ))}
      </div>
      <Link href="/hosting-guide">첫 모임 4주 운영 계획 보기</Link>
    </section>
  );
}
