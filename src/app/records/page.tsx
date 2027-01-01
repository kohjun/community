import { redirect } from "next/navigation";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams({ tab: "records" });
  for (const key of ["libraryId", "q", "category", "meetupType", "sort", "mine", "page"]) {
    const value = params[key];
    if (typeof value === "string" && value) query.set(key, value);
  }
  redirect("/archive?" + query);
}
