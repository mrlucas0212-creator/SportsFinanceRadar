import assert from "node:assert/strict";
import { test } from "node:test";
import { matchFacts, mergeFacts, recapFacts, sideFacts } from "./fact-suggest.ts";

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

test("dữ kiện sau trận: kết quả, dự đoán đã khoá được chấm, thứ hạng trước và sau; mỗi nhãn chỉ một lần", () => {
  const home = { before: palace, after: { ...palace, rank: 10, played: 19, points: 25, goals_for: 22, goals_against: 26 } };
  const away = { before: arsenal, after: { ...arsenal, rank: 2, played: 19, goals_for: 39, goals_against: 14, runs: [] } };
  const forecast = { p_home: 0.2, p_draw: 0.25, p_away: 0.55, scoreline: [{ home: 0, away: 1, p: 0.13 }, { home: 2, away: 1, p: 0.05 }] };
  const facts = recapFacts("vi", { home: 2, away: 1 }, home, away, forecast);
  const of = (label: string) => facts.find((f) => f.label === label)?.value;
  assert.equal(facts[0]!.value, "2–1");
  assert.equal(of("Xác suất Radar AI dành cho kết quả đã xảy ra"), "20%");
  assert.equal(of("Tỉ số Radar AI cho là dễ xảy ra nhất"), "0–1 (13%)");
  assert.equal(of("Xác suất tỉ số 2–1 (Radar AI)"), "5%");
  assert.equal(of("Điểm Brier của dự đoán đã khoá"), "1,01"); // 0,8² + 0,25² + 0,55²
  assert.equal(of("Hạng của Arsenal trước trận"), "1");
  assert.equal(of("Hạng của Arsenal sau trận"), "2");
  assert.equal(new Set(facts.map((f) => f.label)).size, facts.length);
  assert.ok(!recapFacts("en", { home: 0, away: 0 }, home, away, null).some((f) => f.label.includes("Radar AI")), "không có dự đoán khoá thì không bịa");
});
