import { getDatabase } from "@/db/client";
import { currentActor } from "@/server/identity";
import { paymentReconciliationService } from "@/server/payment-reconciliation-service";
import { ParticipationLogin, ParticipationShell } from "@/components/participation-shell";
import { PaymentReconciliationPanel } from "@/components/payment-reconciliation";
import { AppError } from "@/server/errors";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ postId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const actor = await currentActor();
  if (!actor) return <ParticipationLogin />;
  const { postId } = await params;
  const requestedPage = (await searchParams).page;
  const page = typeof requestedPage === "string" ? Number(requestedPage) : 1;
  const currentPage = Number.isInteger(page) && page > 0 && page <= 10000 ? page : 1;
  try {
    return (
      <PaymentReconciliationPanel
        key={postId + ":" + currentPage}
        initial={await paymentReconciliationService(getDatabase()).overview(
          actor,
          postId,
          currentPage,
        )}
      />
    );
  } catch (cause) {
    if (cause instanceof AppError)
      return (
        <ParticipationShell>
          <p className="participation-error">{cause.message}</p>
        </ParticipationShell>
      );
    throw cause;
  }
}
