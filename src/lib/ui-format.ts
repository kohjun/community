type Instant = string | Date | number | null | undefined;

const numbers = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 20 });

export function formatNumber(value: number | bigint) {
  return typeof value === "bigint" || Number.isFinite(value) ? numbers.format(value) : "";
}

// Do not let the browser's device time zone change the date of a Korean event.
function localTime(value: Instant) {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (day) {
      const date = new Date(value + "T00:00:00Z");
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
        ? date
        : null;
    }
    if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null;
  }
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  const shifted = new Date(time + 9 * 3600000);
  return Number.isFinite(shifted.getTime()) ? shifted : null;
}

const pad = (value: number) => String(value).padStart(2, "0");
const dateLabel = (d: Date) =>
  `${String(d.getUTCFullYear()).padStart(4, "0")}. ${pad(d.getUTCMonth() + 1)}. ${pad(d.getUTCDate())}.`;

export function formatDate(value: Instant) {
  const d = localTime(value);
  return d ? dateLabel(d) : "";
}

export function formatDateTime(value: Instant, precision: "minute" | "second" = "minute") {
  const d = localTime(value);
  if (!d) return "";
  if (typeof value === "string" && value.length === 10) return dateLabel(d);
  const clock = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return `${dateLabel(d)} ${clock}${precision === "second" ? ":" + pad(d.getUTCSeconds()) : ""}`;
}
