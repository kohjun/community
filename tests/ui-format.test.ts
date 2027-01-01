import test from "node:test";
import assert from "node:assert/strict";
import { formatDate, formatDateTime, formatNumber } from "../src/lib/ui-format";

test("calendar labels retain Korean dates at midnight and across years", () => {
  assert.equal(formatDate("2026-12-31T15:00:00Z"), "2027. 01. 01.");
  assert.equal(formatDateTime("2026-12-31T15:00:09Z", "second"), "2027. 01. 01. 00:00:09");
  assert.equal(formatDateTime("2027-01-01T00:00:09+09:00"), "2027. 01. 01. 00:00");
  assert.equal(formatDateTime("2024-02-29"), "2024. 02. 29.");
  assert.equal(formatDateTime("2025-02-29"), "");
  assert.equal(formatDateTime("2027-01-01T10:30"), "");
  assert.equal(formatDate(null), "");
  assert.equal(formatDateTime(new Date(NaN)), "");
});

test("display numbers use Korean grouping, preserve precision, and skip missing values", () => {
  assert.equal(formatNumber(12000), "12,000");
  assert.equal(formatNumber(-1500.25), "-1,500.25");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(BigInt("12345678901234567890")), "12,345,678,901,234,567,890");
  assert.equal(formatNumber(NaN), "");
});
