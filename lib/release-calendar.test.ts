import assert from "node:assert/strict";
import { test } from "node:test";
import { releaseInstant, RELEASES, upcomingReleases } from "./release-calendar.ts";

test("giờ công bố: 08:30 giờ miền Đông Mỹ là 13:30 UTC mùa đông và 12:30 UTC mùa hè", () => {
  const at = (date: string) => releaseInstant(RELEASES.find((r) => r.date === date)!);
  assert.equal(at("2027-01-13"), "2027-01-13T13:30:00.000Z");
  assert.equal(at("2027-07-14"), "2027-07-14T12:30:00.000Z");
  assert.equal(at("2027-03-10"), "2027-03-10T13:30:00.000Z"); // trước ngày đổi giờ 14/3
  assert.equal(at("2027-11-10"), "2027-11-10T13:30:00.000Z"); // sau ngày đổi giờ 7/11
});

test("lần công bố sắp tới: bỏ lần đã qua, chỉ số tự tính đi theo chỉ số gốc, hết lịch thì rỗng", () => {
  const next = upcomingReleases("us-inflation", new Date("2027-01-13T14:00:00Z"));
  assert.deepEqual(next.map((r) => [r.reference, r.date]), [["2027-01", "2027-02-11"], ["2027-02", "2027-03-10"]]);
  assert.equal(upcomingReleases("us-real-interest-rate", new Date("2026-12-22T00:00:00Z"), 1)[0]!.reference, "2026-12");
  assert.deepEqual(upcomingReleases("us-inflation", new Date("2028-01-01T00:00:00Z")), []);
  assert.deepEqual(upcomingReleases("eur-usd", new Date("2026-12-22T00:00:00Z")), []);
  // Tháng tham chiếu luôn là tháng liền trước tháng công bố, và ngày tăng dần.
  for (const [k, r] of RELEASES.entries()) {
    const [y, m] = r.reference.split("-").map(Number) as [number, number];
    assert.equal(r.date.slice(0, 7), new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7));
    if (k > 0) assert.ok(r.date > RELEASES[k - 1]!.date);
  }
});
