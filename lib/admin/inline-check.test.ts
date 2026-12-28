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

test("số trong nhãn dùng được khi nhắc lại đúng cụm của nhãn, không thành số tự do", () => {
  const rows = [{ label: "Điểm của Everton trong 5 trận gần nhất", value: "1" }, { label: "Tỉ số dễ xảy ra nhất: Everton thắng 2–0", value: "10%" }, { label: "Everton vào top 4 nếu thắng", value: "23%" }, { label: "Điểm trong 7 trận gần nhất", value: "" }];
  const bad = (text: string, lang: "vi" | "en" = "vi", facts = rows) => flagsOf(text, facts, lang).map((f) => text.slice(f.from, f.to));
  assert.deepEqual(bad("Lấy 1 điểm trong 5 trận gần nhất; thắng 2–0 ở mức 10%; vào top 4 là 23%."), []);
  assert.deepEqual(bad("Thắng 5 trận, ghi 5 bàn, 5 lần gặp nhau gần nhất"), ["5", "5", "5"]);
  assert.deepEqual(bad("Thua 0–2, thắng 2–0"), ["0", "2"]);
  assert.deepEqual(bad("Đứng thứ 4 sau 6 trận gần nhất"), ["4", "6"]);
  assert.deepEqual(bad("Trong 7 trận gần nhất"), ["7"], "dòng chưa có giá trị thì nhãn chưa dùng được");
  assert.deepEqual(bad("1 point from the last 5 matches, not 5 wins", "en", [{ label: "Everton points from the last 5 matches", value: "1" }]), ["5"]);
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

test("bộ kiểm chặn đăng nhận cùng các cụm trong nhãn như ô soạn", () => {
  const row = { label: "Điểm của Everton trong 5 trận gần nhất", value: "1" }, numbers = (text: string) => checkArticle({ title: "", body: { answer_box: "", sections: [{ layer: "data", heading: "", paragraphs: [text] }], key_numbers: [{ ...row, fact_path: "facts.0" }], faq: [] }, facts: { facts: [row.value] }, lang: "vi", glossary: [], published: [], min_words: 0, max_overlap: 1 }).filter((r) => r.rule === "number").map((r) => r.detail);
  assert.deepEqual(numbers("1 điểm trong 5 trận gần nhất"), []);
  assert.deepEqual(numbers("thắng 5 trận"), ["5"]);
});
