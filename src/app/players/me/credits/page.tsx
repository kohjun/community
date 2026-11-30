import { redirect } from "next/navigation";

// Crew credits were retired; old notification links land on My Page.
export default function Page() {
  redirect("/mypage");
}
