import { redirect } from "next/navigation";

export default function RacingPage() {
  redirect("/games?game=racing");
}
