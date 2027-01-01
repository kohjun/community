import Link from "next/link";

const policies = [
  ["terms", "이용약관"],
  ["community", "이용규칙"],
  ["privacy", "개인정보"],
  ["refunds", "취소와 환불"],
] as const;

export function PolicyNavigation({ active }: { active: (typeof policies)[number][0] }) {
  return (
    <nav aria-label="이용 정책" className="ui-segments detail-nav policy-nav">
      {policies.map(([key, title]) => (
        <Link
          key={key}
          href={"/policies/" + key}
          aria-current={active === key ? "page" : undefined}
        >
          {title}
        </Link>
      ))}
    </nav>
  );
}

const settings = [
  ["account", "/settings/account", "계정과 안전"],
  ["appeals", "/settings/appeals", "이의신청"],
  ["support", "/support/inbox", "내 문의"],
] as const;

export function AccountNavigation({
  active,
  closed = false,
}: {
  active: (typeof settings)[number][0];
  closed?: boolean;
}) {
  return (
    <nav aria-label="계정과 문의" className="ui-segments detail-nav">
      {settings.map(([key, href, title]) =>
        closed && key === "appeals" ? null : (
          <Link key={key} href={href} aria-current={active === key ? "page" : undefined}>
            {title}
          </Link>
        ),
      )}
    </nav>
  );
}
