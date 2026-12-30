import assert from "node:assert/strict";
import { test } from "node:test";
import { kbEntryAlternates, readingFor, citation, financeTopics, internalOnly, isRanking, kbCaution, kbGaps, kbPath, relatedEntries, rulesEntry, sportReading } from "./kb-view.ts";

test("dòng dẫn nguồn: đủ phần nào ghi phần đó", () => {
  assert.equal(citation({ source_title: "The Numbers Game", source_authors: "Anderson & Sally", source_year: 2013, locator: "tr. 45" }), "The Numbers Game (Anderson & Sally, 2013), tr. 45");
  assert.equal(citation({ source_title: "Báo cáo", source_authors: null, source_year: 2026, locator: null }), "Báo cáo (2026)");
  assert.equal(citation({ source_title: "Ghi chú", source_authors: null, source_year: null, locator: "mục 2" }), "Ghi chú, mục 2");
  assert.equal(citation({ source_title: null, source_authors: "x", source_year: 1, locator: "y" }), "");
});

test("mục đọc thêm: mỗi chủ đề một mục, điều riêng của trang đứng trước, bỏ điều lệ, xoay theo trang", () => {
  const list = [
    { slug: "nghi", kind: "method" as const, tags: ["ngày nghỉ", "Radar AI"] }, { slug: "nha", kind: "insight" as const, tags: ["sân nhà"] },
    { slug: "a", kind: "method" as const, tags: ["hiệu chuẩn"] }, { slug: "b", kind: "method" as const, tags: ["hiệu chuẩn"] }, { slug: "c", kind: "method" as const, tags: ["hiệu chuẩn"] },
    { slug: "luat", kind: "rule" as const, tags: ["ngày nghỉ", "điều lệ"] }, { slug: "khac", kind: "method" as const, tags: ["lãi suất"] },
  ];
  const got = readingFor(list, ["ngày nghỉ"], ["hiệu chuẩn", "sân nhà"], "vi", 7).map((e) => e.slug);
  assert.equal(got[0], "nghi");
  assert.equal(got.length, 3);
  assert.ok(got.includes("nha") && got.filter((x) => ["a", "b", "c"].includes(x)).length === 1);
  const picks = new Set(Array.from({ length: 40 }, (_, seed) => readingFor(list, [], ["hiệu chuẩn"], "vi", seed)[0]!.slug));
  assert.ok(picks.size > 1);
  assert.deepEqual(readingFor([{ slug: "e", kind: "method" as const, tags: ["home advantage"] }], ["sân nhà"], [], "en", 1).map((e) => e.slug), ["e"]);
  assert.deepEqual(readingFor(list, [], [], "vi", 1), []);
  const neutral = [{ slug: "tl", kind: "method" as const, tags: ["sân nhà", "sân trung lập"] }, { slug: "nha2", kind: "method" as const, tags: ["sân nhà"] }];
  for (let seed = 0; seed < 20; seed++) assert.deepEqual(readingFor(neutral, ["sân nhà"], [], "vi", seed, 3, ["sân trung lập"]).map((e) => e.slug), ["nha2"]);
  assert.deepEqual(readingFor([{ slug: "n", kind: "method" as const, tags: ["home advantage", "neutral venue"] }], ["sân nhà"], [], "en", 1, 3, ["sân trung lập"]), []);
});

test("nhắc khi mục còn nháp hoặc độ tin thấp", () => {
  assert.match(kbCaution({ status: "draft", confidence: "high" })!, /nháp/);
  assert.match(kbCaution({ status: "published", confidence: "low" })!, /nguồn thứ hai/);
  assert.equal(kbCaution({ status: "reviewed", confidence: "medium" }), null);
});

test("đường dẫn trang Kiến thức và mục cùng chủ đề", () => {
  assert.equal(kbPath("vi"), "/vi/kien-thuc");
  assert.equal(kbPath("en", "home-edge"), "/en/knowledge/home-edge");
  const all = [{ slug: "a", tags: ["sân nhà", "may rủi"] }, { slug: "b", tags: ["Sân nhà"] }, { slug: "c", tags: ["hoà"] }, { slug: "d", tags: ["may rủi", "sân nhà"] }];
  assert.deepEqual(relatedEntries(all[0]!, all).map((e) => e.slug), ["d", "b"]);
  assert.deepEqual(relatedEntries(all[2]!, all), []);
});

test("financeTopics: suy chủ đề từ chữ của bài tài chính, cả hai ngôn ngữ", () => {
  assert.deepEqual(financeTopics("ECB giữ nguyên lãi suất, lạm phát tháng 11 hạ nhiệt"), ["lãi suất", "lạm phát", "ECB"]);
  assert.deepEqual(financeTopics("The Fed and the EUR/USD exchange rate"), ["tỉ giá", "Fed"]);
  assert.deepEqual(financeTopics("Lịch công bố tuần này"), []);
  assert.deepEqual(financeTopics("Federer thắng trận"), []);
});

test("kbGaps: chủ đề chưa có mục dùng được, không phân biệt dấu và hoa thường; mục lỗi thời không tính", () => {
  const entries = [{ tags: ["Sân nhà", "radar ai"], status: "draft" }, { tags: ["may rủi"], status: "deprecated" }];
  assert.deepEqual(kbGaps(["sân nhà", "may rủi", "Radar AI", "ngày nghỉ", "ngày nghỉ"], entries), ["may rủi", "ngày nghỉ"]);
});

test("internalOnly: nhận ra nguồn phi thương mại", () => {
  assert.equal(internalOnly("CC BY-NC-SA 4.0 (README): phi thương mại, chia sẻ tương tự."), true);
  assert.equal(internalOnly("MIT (tệp LICENSE)."), false);
  assert.equal(internalOnly(null), false);
});

test("rulesEntry: tìm đúng mục điều lệ của giải, không nhầm mục khác có cùng tên giải", () => {
  const list = [
    { slug: "a", kind: "insight" as const, tags: ["La Liga", "điều lệ"] },
    { slug: "b", kind: "rule" as const, tags: ["điều lệ", "xếp hạng", "Serie A"] },
    { slug: "c", kind: "rule" as const, tags: ["Điều lệ", "xếp hạng", "la liga"] },
  ];
  assert.equal(rulesEntry(list, "La Liga")?.slug, "c");
  assert.equal(rulesEntry(list, "Ligue 1"), null);
  assert.equal(rulesEntry([{ slug: "e", kind: "rule" as const, tags: ["rules", "standings", "Premier League"] }], "Premier League", "en")?.slug, "e");
  assert.equal(rulesEntry(list, "La Liga", "en"), null);
  // Giải chỉ có mục thể thức thì dẫn tới mục đó; có mục điều lệ thì điều lệ thắng, dù đứng sau.
  const format = { slug: "f", kind: "rule" as const, tags: ["thể thức", "Championship"] };
  assert.equal(rulesEntry([format], "Championship")?.slug, "f");
  assert.equal(isRanking(format, "vi"), false);
  assert.equal(isRanking({ tags: ["Điều lệ"] }, "vi"), true);
  assert.equal(rulesEntry([format, { slug: "g", kind: "rule" as const, tags: ["điều lệ", "Championship"] }], "Championship")?.slug, "g");
  assert.equal(rulesEntry([{ slug: "h", kind: "rule" as const, tags: ["format", "Championship"] }], "Championship", "en")?.slug, "h");
});

test("sportReading: mục của giải lên trước, mục chung của môn theo sau, không lẫn giải khác hay môn khác", () => {
  const list = [
    { slug: "chung", tags: ["luật thi đấu", "Bóng rổ"] }, { slug: "wnba", tags: ["bóng rổ", "WNBA"] }, { slug: "ca-hai", tags: ["bóng rổ", "NBA", "WNBA"] },
    { slug: "nba", tags: ["điều lệ", "NBA", "bóng rổ"] }, { slug: "bong-chuyen", tags: ["bóng chuyền", "luật thi đấu"] },
  ];
  const got = (league: string | null, limit?: number) => sportReading(list, "Bóng rổ", league, ["NBA", "WNBA", "KBL"], limit).map((e) => e.slug);
  assert.deepEqual(got("NBA"), ["nba", "ca-hai", "chung"]);
  assert.deepEqual(got("KBL"), ["chung"]);
  assert.deepEqual(got(null), ["chung", "wnba", "ca-hai", "nba"]);
  assert.deepEqual(got("NBA", 1), ["nba"]);
  // Trang môn: luật chung lên trước cả khi điều lệ của giải được nạp sau và đứng đầu danh sách.
  assert.deepEqual(sportReading(list.toReversed(), "Bóng rổ", null, ["NBA", "WNBA"], 2).map((e) => e.slug), ["chung", "nba"]);
});

test("sportReading: bài nhập môn đứng đầu luật chung dù đăng trước, nhưng không chen lên trên mục của giải", () => {
  const list = [
    { slug: "volleyball-in-or-out", tags: ["volleyball"] }, { slug: "volleyball-three-touches-substitutions-and-the-libero", tags: ["volleyball"] },
    { slug: "volleyball-points-sets-and-matches", tags: ["volleyball"] }, { slug: "vnl", tags: ["rules", "volleyball", "VNL"] },
  ];
  const got = (league: string | null, limit?: number) => sportReading(list, "Volleyball", league, ["VNL"], limit).map((e) => e.slug);
  assert.deepEqual(got(null, 2), ["volleyball-points-sets-and-matches", "volleyball-three-touches-substitutions-and-the-libero"]);
  assert.deepEqual(got("VNL", 3), ["vnl", "volleyball-points-sets-and-matches", "volleyball-three-touches-substitutions-and-the-libero"]);
  const football = [{ slug: "bong-da-the-vang-nhung-loi-nao", tags: ["bóng đá"] }, { slug: "bong-da-90-phut-va-bu-gio", tags: ["bóng đá"] }];
  assert.deepEqual(sportReading(football, "Bóng đá", null, [], 1).map((e) => e.slug), ["bong-da-90-phut-va-bu-gio"]);
  const hoops = ["basketball-charge-or-block", "basketball-24-seconds-and-the-14-second-reset", "fiba-basketball-four-ten-minute-quarters"].map((slug) => ({ slug, tags: ["basketball"] }));
  assert.deepEqual(sportReading(hoops, "Basketball", null, [], 2).map((e) => e.slug), ["fiba-basketball-four-ten-minute-quarters", "basketball-24-seconds-and-the-14-second-reset"]);
});

test("sportReading: NBA có bộ luật riêng nên không dẫn sang mục chỉ nói luật FIBA; giải khác thì vẫn dẫn", () => {
  const vi = [{ slug: "fiba", tags: ["bóng rổ", "luật FIBA"] }, { slug: "chung", tags: ["bóng rổ"] }], en = [{ slug: "fiba", tags: ["basketball", "FIBA rules"] }];
  assert.deepEqual(sportReading(vi, "Bóng rổ", "NBA", ["NBA", "KBL"]).map((e) => e.slug), ["chung"]);
  assert.deepEqual(sportReading(vi, "Bóng rổ", "KBL", ["NBA", "KBL"]).map((e) => e.slug), ["fiba", "chung"]);
  assert.deepEqual(sportReading(vi, "Bóng rổ", null, ["NBA", "KBL"]).map((e) => e.slug), ["fiba", "chung"]);
  assert.deepEqual(sportReading(en, "Basketball", "WNBA", ["NBA", "WNBA"]), []);
});

test("bản ngôn ngữ kia của một mục chỉ được khai khi đang đăng", () => {
  const e = { lang: "vi" as const, slug: "a", twin_slug: "a-en" };
  assert.deepEqual(kbEntryAlternates(e, new Set(["a-en"])), { canonical: "/vi/kien-thuc/a", languages: { vi: "/vi/kien-thuc/a", en: "/en/knowledge/a-en", "x-default": "/vi/kien-thuc/a" } });
  assert.deepEqual(kbEntryAlternates(e, new Set()), { canonical: "/vi/kien-thuc/a" });
  assert.deepEqual(kbEntryAlternates({ lang: "en", slug: "b", twin_slug: null }, new Set(["x"])), { canonical: "/en/knowledge/b" });
});
