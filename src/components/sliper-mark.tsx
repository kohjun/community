import { SLIPER_SLIPPER_PATH } from "@/domain/sliper-brand";

/** Vector slipper mark: crisp at any size, unlike the 1254px raster logo it replaces in headers. */
export function SliperMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path fill="#fff" d={SLIPER_SLIPPER_PATH} />
    </svg>
  );
}
