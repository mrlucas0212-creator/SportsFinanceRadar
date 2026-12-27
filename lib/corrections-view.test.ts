import assert from "node:assert/strict";
import { test } from "node:test";
import { correctionsAlternates, correctionsText, eventOf, score, tally } from "./corrections-view.ts";

test("phân loại lần đính chính theo điều người đọc cần biết", () => {
  assert.equal(eventOf({ kind: "result", new_status: "finished" }), "score");
  assert.equal(eventOf({ kind: "result", new_status: "scheduled" }), "withdrawn");
  assert.equal(eventOf({ kind: "result", new_status: "postponed" }), "withdrawn");
  assert.equal(eventOf({ kind: "refused", new_status: "live" }), "kept");
  assert.equal(eventOf({ kind: "kickoff", new_status: "scheduled" }), "moved");
  assert.deepEqual(tally([{ kind: "result", new_status: "finished" }, { kind: "refused", new_status: "live" }, { kind: "refused", new_status: "scheduled" }]), { score: 1, withdrawn: 0, kept: 2, moved: 0 });
});

test("tỉ số thiếu một vế thì không ghép; chữ hai ngôn ngữ đủ mọi trạng thái", () => {
  assert.equal(score(2, 0), "2–0");
  assert.equal(score(null, 0), null);
  for (const l of ["vi", "en"] as const) {
    const t = correctionsText(l);
    for (const s of ["scheduled", "live", "halftime", "finished", "postponed", "cancelled"]) assert.ok(t.status[s], `${l} thiếu ${s}`);
    assert.match(t.detail.kept("2–0", t.status.live!), /2–0/);
  }
  assert.equal((correctionsAlternates("en").languages as Record<string, string>).vi, "/vi/dinh-chinh");
});
