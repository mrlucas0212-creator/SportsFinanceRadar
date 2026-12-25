import assert from "node:assert/strict";
import { test } from "node:test";
import { matchFacts, mergeFacts, sideFacts } from "./fact-suggest.ts";

const arsenal = { name: "Arsenal", rank: 1, played: 18, points: 42, goals_for: 38, goals_against: 12, runs: [{ kind: "unbeaten" as const, length: 11 }] };
const palace = { name: "Crystal Palace", rank: 12, played: 18, points: 22, goals_for: 20, goals_against: 25, runs: [] };

test("dữ kiện một đội: mỗi dòng một số, chuỗi trận thành một dòng", () => {
  assert.deepEqual(sideFacts("vi", arsenal), [
    { label: "Hạng của Arsenal", value: "1" }, { label: "Điểm của Arsenal", value: "42" }, { label: "Số trận đã đá của Arsenal", value: "18" },
    { label: "Bàn thắng của Arsenal", value: "38" }, { label: "Bàn thua của Arsenal", value: "12" }, { label: "Chuỗi bất bại của Arsenal", value: "11" },
  ]);
  assert.deepEqual(sideFacts("en", { ...arsenal, played: 0 }), []);
});

test("dữ kiện một trận: hai đội rồi tới xác suất và bàn kỳ vọng của Radar AI; chưa có dự đoán thì không bịa", () => {
  const facts = matchFacts("vi", palace, arsenal, { p_home: 0.2, p_draw: 0.246, p_away: 0.554, expected_goals: { home: 0.94, away: 1.72 } });
  assert.deepEqual(facts.slice(-5), [
    { label: "Xác suất Crystal Palace thắng (Radar AI)", value: "20%" }, { label: "Xác suất hoà (Radar AI)", value: "25%" }, { label: "Xác suất Arsenal thắng (Radar AI)", value: "55%" },
    { label: "Bàn kỳ vọng của Crystal Palace (Radar AI)", value: "0,9" }, { label: "Bàn kỳ vọng của Arsenal (Radar AI)", value: "1,7" },
  ]);
  assert.ok(!matchFacts("en", palace, arsenal, null).some((f) => f.label.includes("Radar AI")));
  assert.equal(matchFacts("en", palace, arsenal, null)[0]!.label, "Crystal Palace league position");
});

test("gộp gợi ý: cập nhật dòng trùng nhãn, giữ dòng tự gõ, bỏ dòng trống", () => {
  const merged = mergeFacts([{ label: "Điểm của Arsenal", value: "39" }, { label: "Khoảng cách với đội nhì", value: "5" }, { label: "", value: "" }], sideFacts("vi", arsenal).slice(0, 2));
  assert.deepEqual(merged, [{ label: "Điểm của Arsenal", value: "42" }, { label: "Khoảng cách với đội nhì", value: "5" }, { label: "Hạng của Arsenal", value: "1" }]);
});
