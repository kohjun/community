export function LoadingSkeleton({
  label = "불러오는 중",
  rows = 4,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div className="ui-skeleton" role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="ui-skeleton__row" />
        ))}
      </div>
    </div>
  );
}
