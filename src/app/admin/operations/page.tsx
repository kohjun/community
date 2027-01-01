import { AdminAccessNotice } from "@/components/admin-access-notice";
import { getDatabase } from "@/db/client";
import { currentActor } from "@/server/identity";
import { safetyService } from "@/server/safety-service";
import { operationsService } from "@/server/operations-service";
import { operationsQuerySchema } from "@/domain/operations";
import { OperationsCenter } from "@/components/operations-center";
import { AppError } from "@/server/errors";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await currentActor(),
    database = getDatabase();
  const denied = <AdminAccessNotice title="통합 처리함" path="/admin/operations" staff />;
  if (!(await safetyService(database).role(actor))) return denied;
  const params = await searchParams;
  const parsed = operationsQuerySchema.safeParse({
    ...(typeof params.kind === "string" ? { kind: params.kind } : {}),
    ...(typeof params.stage === "string" ? { stage: params.stage } : {}),
    ...(typeof params.assignment === "string" ? { assignment: params.assignment } : {}),
    ...(typeof params.page === "string" ? { page: params.page } : {}),
  });
  const query = parsed.success ? parsed.data : operationsQuerySchema.parse({});
  try {
    const initial = await operationsService(database).list(actor, query);
    return <OperationsCenter initial={initial} initialQuery={{ ...query, page: initial.page }} />;
  } catch (error) {
    if (error instanceof AppError && ["FORBIDDEN", "UNAUTHENTICATED"].includes(error.code))
      return denied;
    throw error;
  }
}
