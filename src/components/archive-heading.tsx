import Link from "next/link";
import { Plus } from "lucide-react";
import type { LibraryKind } from "@/domain/library";
export function ArchiveHeading({
  canWrite = false,
  kind,
}: {
  canWrite?: boolean;
  kind?: LibraryKind | "";
}) {
  return (
    <header className="marketplace-hero">
      <div>
        <h1>아카이브</h1>
      </div>
      {canWrite && (
        <Link
          href={kind === "template" ? "/archive/new?kind=template" : "/archive/new"}
          className="participation-secondary"
        >
          <Plus aria-hidden="true" size={17} />
          자료 올리기
        </Link>
      )}
    </header>
  );
}
