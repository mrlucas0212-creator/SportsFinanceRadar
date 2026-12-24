import assert from "node:assert/strict";
import { test } from "node:test";
import { checkArticle, type ArticleBody, type CheckInput, type Rejection } from "./article-check.ts";

// Đội, cầu thủ và số liệu dưới đây là bịa, chỉ để kiểm bộ kiểm.
const facts = {
  schema_version: 1,
  match: { id: 987, kickoff_at: "2027-03-20T12:15:00Z", competition: "Giải Mẫu", round: "Vòng 18", venue: "Sân Mẫu" },
  teams: {
    home: { id: 1, name: "Sông Lam Mẫu", index: 1534.6, index_rank: 3, form_last5: "TTHBT", rest_days: 6 },
    away: { id: 2, name: "Biển Xanh Mẫu", index: 1478.2, index_rank: 8, form_last5: "BHBTB", rest_days: 4 },
  },
  head_to_head: [{ date: "2026-10-04", home: "Biển Xanh Mẫu", away: "Sông Lam Mẫu", score: "1-1" }],
  availability: [{ team: "Biển Xanh Mẫu", player: "Trần Văn Thử", type: "suspended", detail: "" }, { team: "Sông Lam Mẫu", player: "Lê Quốc Giả", type: "injury", detail: "" }],
  model: { p_home: 0.512, p_draw: 0.267, p_away: 0.221, top_scorelines: [{ home: 1, away: 0, p: 0.124 }], reasons: [] },
  mystic: [{ system: "numerology", result: { personal_year: 7 }, limits_note: "" }],
};

const good: ArticleBody = {
  answer_box: "Sông Lam Mẫu gặp Biển Xanh Mẫu lúc 19:15 ngày 20/3/2027. Mô hình cho đội chủ nhà 51% cơ hội thắng.",
  sections: [
    { layer: "data", heading: "Phong độ và lực lượng", paragraphs: [
      "Đội chủ nhà xếp hạng 3 theo Radar Index với 1.535 điểm, còn CLB Biển Xanh Mẫu đứng thứ 8. Lượt đi hai đội hoà 1-1.",
      "Đội khách vắng Trần Văn Thử vì treo giò và chỉ được nghỉ 4 ngày trước trận này.",
    ] },
    { layer: "model", heading: "Mô hình nói gì", paragraphs: ["Khả năng hoà là 26,7%, đội khách thắng 22%. Tỉ số dễ xảy ra nhất là 1-0, với 12,4%."] },
    { layer: "mystic", heading: "Góc huyền học", paragraphs: ["Theo thần số, đội trưởng chủ nhà đang ở năm cá nhân số 7. Đây là góc văn hoá để tham khảo."] },
  ],
  key_numbers: [{ label: "Chủ nhà thắng", value: "51%", fact_path: "model.p_home" }, { label: "Điểm Index", value: "1.535", fact_path: "teams.home.index" }],
  faq: [{ q: "Trận đấu diễn ra khi nào?", a: "Bóng lăn lúc 19:15, giờ Việt Nam." }],
};

const run = (edit: (b: ArticleBody) => void = () => {}, extra: Partial<CheckInput> = {}): Rejection[] => {
  const body = structuredClone(good);
  edit(body);
  return checkArticle({ title: "Nhận định Sông Lam Mẫu gặp Biển Xanh Mẫu", body, facts, lang: "vi", glossary: ["Việt Nam"], published: [], min_words: 60, max_overlap: 0.3, ...extra });
};
const only = (found: Rejection[], rule: Rejection["rule"], detail?: string) => {
  assert.ok(found.length > 0, `không bắt được ${rule}`);
  assert.deepEqual([...new Set(found.map((r) => r.rule))], [rule], JSON.stringify(found));
  if (detail) assert.ok(found.some((r) => r.detail === detail), JSON.stringify(found));
};
const say = (text: string) => (b: ArticleBody) => void b.sections[0]!.paragraphs.push(text);

test("bài đúng dữ kiện thì qua", () => assert.deepEqual(run(), []));

test("lỗi 1a: con số không có trong gói dữ kiện", () => {
  only(run(say("Đội chủ nhà đã ghi 27 bàn.")), "number", "27");
  only(run(say("Khả năng thắng là 58%.")), "number", "58%");
  only(run(say("Khả năng thắng là 58 phần trăm.")), "number", "58%");
  only(run(say("Mã trận là 987.")), "number", "987");
  // 51 có thật dưới dạng phần trăm, nhưng "51 bàn" thì không.
  only(run(say("Họ đã ghi 51 bàn.")), "number", "51");
  only(run((b) => void (b.key_numbers[0]!.value = "52%")), "number");
  only(run((b) => void b.key_numbers.push({ label: "x", value: "3", fact_path: "teams.home.titles" })), "number");
});

test("ngày giờ: nhiều cách viết đều nhận, sai thì bắt, và không cho mượn làm con số thường", () => {
  for (const ok of ["19h15 ngày 20 tháng 3 năm 2027", "19 giờ 15 ngày 20/3", "12:15 giờ quốc tế", "ngày 4/10/2026"]) assert.deepEqual(run(say(`Lịch: ${ok}.`)), [], ok);
  only(run(say("Bóng lăn lúc 20:15.")), "number", "20:15");
  only(run(say("Trận đấu ngày 21/3.")), "number", "21/3");
  only(run(say("Đội khách thắng 19 trận.")), "number", "19");
});

test("lỗi 1b: tên riêng không có trong gói dữ kiện", () => {
  only(run(say("Tiền đạo Phạm Không Có sẽ đá chính.")), "name", "Phạm Không Có");
  // Ghép họ của người này với tên của người kia vẫn là tên bịa.
  only(run(say("Đội khách thiếu Trần Quốc Giả.")), "name", "Trần Quốc Giả");
  only(run(say("Phạm Không Có sẽ đá chính.")), "name");
});

test("lỗi 2: từ cấm", () => {
  only(run(say("Cửa này Chắc Thắng.".toLowerCase())), "banned_word", "chắc thắng");
});

test("lỗi 3: quá ngắn hoặc không có dữ kiện riêng của Lucas", () => {
  only(run(undefined, { min_words: 5000 }), "too_short");
  only(run((b) => void (b.key_numbers = [{ label: "Ngày nghỉ", value: "6", fact_path: "teams.home.rest_days" }])), "no_lucas_fact");
});

test("lỗi 4: trùng bài đã đăng", () => {
  const old = good.sections.flatMap((s) => s.paragraphs).join("\n");
  only(run(undefined, { published: ["Một bài khác hẳn về chủ đề khác, không liên quan gì.", old] }), "duplicate");
});

test("lỗi 5: huyền học lọt ra ngoài khối của nó", () => {
  only(run((b) => void b.sections[1]!.paragraphs.push("Ngũ hành cũng ủng hộ đội chủ nhà.")), "mystic_layer", "ngũ hành");
  only(run((b) => void (b.answer_box += " Quẻ cũng nghiêng về chủ nhà.")), "mystic_layer", "quẻ");
  // Con số của lớp huyền học không được dùng ở lớp khác.
  only(run(say("Đội chủ nhà thắng 7 trận.")), "number", "7");
  assert.ok(run(undefined, { facts: { ...facts, mystic: [] } }).some((r) => r.rule === "mystic_layer"));
});

test("bài tiếng Anh dùng cùng luật", () => {
  const body: ArticleBody = {
    answer_box: "Sông Lam Mẫu host Biển Xanh Mẫu at 7:15 pm on 20 March 2027. Our model gives the hosts a 51.2% chance.",
    sections: [{ layer: "model", heading: "What the model says", paragraphs: ["The draw sits at 26.7%. The hosts rank 3rd on the Radar Index."] }],
    key_numbers: [{ label: "Home win", value: "51.2%", fact_path: "model.p_home" }],
    faq: [],
  };
  const input: CheckInput = { title: "Sông Lam Mẫu v Biển Xanh Mẫu preview", body, facts, lang: "en", glossary: [], published: [], min_words: 20, max_overlap: 0.3 };
  assert.deepEqual(checkArticle(input), []);
  body.sections[0]!.paragraphs.push("It is a sure bet for John Nobody.");
  assert.deepEqual(checkArticle(input).map((r) => r.rule).sort(), ["banned_word", "name"]);
});

test("ngày giờ người viết gõ tay trong bảng dữ kiện được nhận, và không cho mượn làm con số thường", () => {
  const typed = { facts: ["19:30, 26/12"] };
  assert.deepEqual(run(say("Trận đá lúc 19:30 ngày 26/12."), { facts: { ...facts, ...typed } }).filter((r) => r.rule === "number"), []);
  assert.ok(run(say("Đội thắng 26 trận."), { facts: { ...facts, ...typed } }).some((r) => r.rule === "number" && r.detail === "26"));
});
