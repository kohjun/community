import Link from "next/link";
import { ParticipationShell } from "./participation-shell";

export function AdminAccessNotice({
  title,
  path,
  staff = false,
}: {
  title: string;
  path: string;
  staff?: boolean;
}) {
  return (
    <ParticipationShell advertising={false}>
      <section className="admin-access-notice">
        <h1>{title}</h1>
        <p>{staff ? "운영 권한" : "관리자 권한"}이 있는 계정으로 로그인해주세요.</p>
        <Link className="participation-primary" href={"/login?returnTo=" + path}>
          로그인하기
        </Link>
      </section>
    </ParticipationShell>
  );
}
