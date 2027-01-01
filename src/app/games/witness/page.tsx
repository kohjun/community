import { redirect } from "next/navigation";

export default function WitnessPage() {
  redirect("/games?game=witness");
}
