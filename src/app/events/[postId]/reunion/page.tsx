import { redirect } from "next/navigation";

// The "experience · photos · next activity" page was retired; send old links to the event.
export default async function Page({ params }: { params: Promise<{ postId: string }> }) {
  redirect(`/events/${(await params).postId}`);
}
