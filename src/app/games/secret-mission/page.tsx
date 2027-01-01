import { redirect } from "next/navigation";

export default function SecretMissionPage() {
  redirect("/games?game=secret-mission");
}
