import assert from "node:assert/strict";
import { test } from "node:test";
import { checkArticle } from "../article-check.ts";
import { sideFacts } from "../fact-suggest.ts";
import { compareTable, flagsOf } from "./inline-check.ts";

const facts = ["18", "57%", "26/12", "1.234", "2–1"].map((value) => ({ value }));
const found = (text: string) => flagsOf(text, facts, "vi").map((f) => `${f.kind}:${text.slice(f.from, f.to)}`);

test("gạch chân đúng con số chưa có trong bảng, đúng vị trí", () => {
  assert.deepEqual(found("Có 18 điểm, 57% thắng, ngày 26/12, thắng 2–1, 1.234 người."), []);
  assert.deepEqual(found("Có 19 điểm, 58% thắng, ngày 27/12 lúc 19:30, 1.235 người."), ["number:19", "number:58%", "number:27/12", "number:19:30", "number:1.235"]);
  assert.deepEqual(found("Có \uFFFC điểm"), []);
});

test("cụm cấm, văn mẫu và cách gọi", () => {
  assert.deepEqual(found("Mô hình cho thấy kèo thơm, hứa hẹn sẽ hay."), ["name:Mô hình", "banned:kèo thơm", "cliche:hứa hẹn sẽ"]);
});

test("ô soạn và bộ kiểm chặn đăng thấy cùng các con số", () => {
  const text = "Ngày 3 tháng 4 lúc 7 giờ 15, thua 0–3, 45,5 phần trăm và 18 điểm.";
  const body = { answer_box: "", sections: [{ layer: "data" as const, heading: "", paragraphs: [text] }], key_numbers: [], faq: [] };
  const blocked = checkArticle({ title: "", body, facts: { facts: facts.map((f) => f.value) }, lang: "vi", glossary: [], published: [], min_words: 0, max_overlap: 1 }).filter((r) => r.rule === "number");
  assert.equal(flagsOf(text, facts, "vi").length, blocked.length);
});

test("bảng so sánh: mỗi hàng một cặp nhãn, ô số gắn với bảng dữ kiện", () => {
  const side = (name: string, points: number) => ({ name, rank: 1, played: 16, points, goals_for: 20, goals_against: 9, runs: [] });
  for (const lang of ["vi", "en"] as const) {
    const extra = lang === "vi" ? ["Xác suất Everton thắng (Radar AI)", "Xác suất Sunderland thắng (Radar AI)", "Bàn kỳ vọng của Everton (Radar AI)", "Bàn kỳ vọng của Sunderland (Radar AI)"].map((label) => ({ label, value: "1" })) : [];
    const t = compareTable([...sideFacts(lang, side("Everton", 18)), ...sideFacts(lang, side("Sunderland", 14)), ...extra], ["Everton", "Sunderland"], lang)!;
    assert.deepEqual(t.rows.map((r) => r[0]), lang === "vi" ? ["Hạng", "Điểm", "Số trận đã đá", "Bàn thắng", "Bàn thua", "Xác suất thắng (Radar AI)", "Bàn kỳ vọng (Radar AI)"] : ["League position", "Points", "Matches played", "Goals scored", "Goals conceded"]);
    assert.match(t.rows[1]![1]!, /^\{\{.*Everton.*\}\}$/);
  }
  assert.equal(compareTable(facts.map((f) => ({ ...f, label: "x" })), ["A", "B"], "vi"), null);
});
