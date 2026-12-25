import assert from "node:assert/strict";
import { test } from "node:test";
import { inForce, lockInForce } from "./lock-in-force.ts";

test("dời dưới 24 giờ thì bản khoá còn hiệu lực, từ 24 giờ thì hết; hai chiều như nhau", () => {
  const at = "2026-12-28T15:00:00+00:00";
  for (const [to, ok] of [["2026-12-28T15:00:00Z", true], ["2026-12-28T17:30:00Z", true], ["2026-12-29T14:59:59Z", true], ["2026-12-29T15:00:00Z", false], ["2027-01-20T19:45:00Z", false], ["2026-12-27T15:00:00Z", false]] as const) assert.equal(lockInForce(at, to), ok, to);
  assert.deepEqual(inForce([{ id: 1, kickoff_at: at, match: { kickoff_at: "2027-01-20T19:45:00Z" } }, { id: 2, kickoff_at: "2027-01-20T19:45:00Z", match: { kickoff_at: "2027-01-20T19:45:00Z" } }]).map((r) => r.id), [2]);
});
