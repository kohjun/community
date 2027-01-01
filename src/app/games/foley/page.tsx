import { redirect } from "next/navigation";

export default function FoleyPage() {
  redirect("/games?game=foley");
}
