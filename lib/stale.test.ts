import assert from "node:assert/strict";
import { test } from "node:test";
import { isStale } from "./stale.ts";

test("báo cũ: chỉ khi bản dựng quá 12 giờ; thời điểm dựng hỏng thì không báo bừa", () => {
  const built = "2026-12-24T00:00:00Z";
  assert.equal(isStale(built, Date.parse("2026-12-24T11:59:00Z")), false);
  assert.equal(isStale(built, Date.parse("2026-12-24T12:01:00Z")), true);
  assert.equal(isStale("", Date.parse("2026-12-24T12:01:00Z")), false);
  assert.equal(isStale(built, Date.parse("2026-12-23T00:00:00Z")), false);
});
