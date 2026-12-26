import assert from "node:assert/strict";
import { test } from "node:test";
import { gate, parseIncoming, toDraft, type GateInput, type Incoming } from "./machine-article.ts";

// Trận, đội và con số đều là giả.
const para = (n: number) => Array.from({ length: n }, (_, i) => `Câu thử số ${["một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín", "mười"][i % 10]} nói về đội chủ nhà và đội khách theo cách riêng của đoạn ${["đầu", "giữa", "cuối", "thêm", "phụ"][Math.floor(i / 10) % 5]}.`).join(" ");
const article: Incoming = {
  match_id: 9, lang: "vi", slug: "nhan-dinh-thu", title: "Nhận định thử: đội chủ nhà tiếp đội khách", summary: "Tóm tắt thử đủ dài để qua bộ kiểm của trang quản trị.", answer_box: "Câu trả lời ngắn cho câu hỏi chính, đủ dài để qua bộ kiểm.",
  sections: [{ layer: "data", heading: "Hai đội đang ở đâu", text: para(25) }, { layer: "model", heading: "Radar AI nói gì", text: para(10) }],
  facts: Array.from({ length: 8 }, (_, i) => ({ label: i === 0 ? "Xác suất theo Radar AI" : `Dòng ${"abcdefgh"[i]}`, value: `${11 + i}%` })),
  faq: [{ q: "Hỏi một?", a: "Đáp một." }, { q: "Hỏi hai?", a: "Đáp hai." }], sources: "Nguồn thử | https://example.com",
  seo_title: "Nhận định thử đội chủ nhà gặp đội khách", seo_description: "Mô tả thử dài vừa đủ cho ô mô tả SEO của bài nhận định, viết để qua bộ kiểm.",
};
const NOW = Date.parse("2026-12-26T00:00:00Z");
// Mọi dòng trong bảng dữ kiện giả đều có trên trang với đúng giá trị.
const input = (over: Partial<GateInput> = {}): GateInput => ({ views: [{ facts: article.facts }], locked: true, kickoff_at: "2026-12-28T15:00:00Z", status: "scheduled", pair: ["Đội chủ nhà", "Đội khách"], names: [], published: [], now: NOW, ...over });

test("tệp bài sai hình dạng bị từ chối kèm lý do", () => {
  assert.ok("article" in parseIncoming(article));
  assert.deepEqual(parseIncoming([]), { error: "tệp không phải một đối tượng JSON" });
  assert.match((parseIncoming({ ...article, lang: "fr" }) as { error: string }).error, /lang/);
  assert.match((parseIncoming({ ...article, title: 3 }) as { error: string }).error, /title/);
  assert.match((parseIncoming({ ...article, sections: [{ layer: "mystic", heading: "x", text: "y" }] }) as { error: string }).error, /lớp data và model/);
  // Khoá lạ (ví dụ tự xưng tác giả, tự đặt trạng thái) bị bỏ, không đi tiếp.
  const parsed = parseIncoming({ ...article, status: "published", author_id: 7 }) as { article: Incoming };
  assert.ok(!("status" in parsed.article) && !("author_id" in parsed.article));
});

test("dữ kiện khớp trang vẫn chưa đủ: bài lên web không qua người duyệt nên phải đạt điểm chuẩn", () => {
  const v = gate(toDraft(article, 1, null), input());
  // Bài giả này đúng số nhưng viết sơ sài: cổng chỉ còn chặn vì điểm chuẩn, và nói việc nên sửa.
  assert.equal(v.problems.length, 1);
  assert.match(v.problems[0]!, /^điểm chuẩn bài \d+\/100, cần từ 80\. Việc nên sửa trước: /);
  assert.ok(v.report.score && v.report.score.total < 80);
  assert.equal(v.report.checked_at, "2026-12-26T00:00:00.000Z");
  assert.equal(toDraft(article, 1, null).origin, "machine");
});

test("máy không được để dòng nào cho người tự đối chiếu, không viết sát giờ, không viết lớp mô hình khi chưa khoá", () => {
  const d = toDraft(article, 1, null);
  assert.match(gate(d, input({ views: [{ facts: article.facts.slice(1) }] })).problems.join("\n"), /Xác suất theo Radar AI.*không đối chiếu được/);
  assert.match(gate(d, input({ views: [{ facts: article.facts.map((f, i) => (i === 3 ? { ...f, value: "y" } : f)) }] })).problems.join("\n"), /Dòng d.*trang là "y"/);
  assert.match(gate(d, input({ kickoff_at: "2026-12-26T05:00:00Z" })).problems.join("\n"), /còn dưới 6 giờ/);
  assert.match(gate(d, input({ status: "finished" })).problems.join("\n"), /không còn nhận bài/);
  assert.match(gate(d, input({ locked: false })).problems.join("\n"), /chưa có dự đoán khoá/);
  assert.match(gate(toDraft({ ...article, facts: article.facts.slice(0, 5) }, 1, null), input()).problems.join("\n"), /cần ít nhất 8/);
  assert.match(gate(toDraft({ ...article, facts: article.facts.map((f, i) => (i === 0 ? { ...f, label: "Dòng a" } : f)) }, 1, null), input({ views: [{ facts: article.facts.map((f, i) => (i === 0 ? { ...f, label: "Dòng a" } : f)) }] })).problems.join("\n"), /không có dòng Radar AI/);
});
