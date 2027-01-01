import { CUP_NAME, CUP_PATH } from "./cup-view.ts";
import { glossaryPath } from "./glossary.ts";
import type { Locale } from "./i18n";
import { INDEX_PATH } from "./index-view.ts";
import { financePath } from "./indicator-view.ts";
import { infoPath } from "./info-text.ts";
import { LEAGUE_BACKTEST } from "./league-backtest.ts";
import { isFeatured, LEAGUES, leaguePath } from "./leagues.ts";
import { methodPath } from "./method-text.ts";
import { scoreboardPath } from "./scoreboard-view.ts";
import { correctionsPath, correctionsText } from "./corrections-view.ts";
import { SPORT_TEXT } from "./sport-text.ts";
import { sportPath } from "./sports.ts";
import { LEDGER_URL, SITE_NAME, SITE_URL } from "./site.ts";

const TEXT = {
  vi: {
    summary: "Trang số liệu thể thao và tài chính song ngữ Việt–Anh. Mỗi trang tách ba lớp: Số liệu (từ nguồn chính thức), Radar AI (xác suất do trang tự tính, khoá trước giờ bóng lăn và chấm điểm công khai) và Huyền học (chỉ ở thể thao, để giải trí). Trang không đưa tỷ lệ cược và không khuyên đặt cược hay đầu tư.",
    data: "Số liệu", method: "Phương pháp và độ tin cậy", facts: "Điều cần biết khi trích dẫn", about: "Về trang",
    league: (name: string, country: string) => `Bảng xếp hạng, lịch thi đấu, kết quả và dự báo cả mùa của giải vô địch quốc gia ${country}.`,
    matchLeague: (name: string, country: string) => `Bảng xếp hạng, lịch thi đấu, kết quả và dự đoán từng trận của ${name} (${country}).`,
    dataLeague: (name: string, country: string) => `Bảng xếp hạng, lịch thi đấu và kết quả của ${name} (${country}); chưa có dự báo.`,
    cup: "Bảng vòng phân hạng 36 đội, lịch và cơ hội đi tiếp của từng đội.",
    index: "Xếp hạng sức mạnh các câu lạc bộ châu Âu trên một thang chung, kèm khoảng dao động.",
    finance: "Lãi suất, lạm phát, tỷ giá từ ECB, Fed New York và BLS, kèm ngày và nguồn của từng con số.",
    methodLine: "Mỗi con số có nghĩa gì, dựa trên điều gì, còn yếu ở đâu, và kết quả kiểm lại trên dữ liệu cũ.",
    scoreboard: "Mọi dự đoán đã khoá và điểm chấm sau trận, so với mốc đoán đều.",
    ledger: "Sổ cái dự đoán công khai, chỉ ghi thêm, lưu trên GitHub.",
    glossary: "Định nghĩa ngắn và ví dụ cho các thuật ngữ dự báo, bóng đá, tài chính.",
    factList: [
      "Nguồn: football-data.org (lịch, kết quả, danh sách đội), Highlightly (sự kiện, đội hình ra sân, thống kê trận), Wikidata (hồ sơ), ECB, Federal Reserve Bank of New York, BLS (tài chính).",
      "Xác suất trên trang là kết quả của Radar AI, không phải tỷ lệ cược và không phải lời khuyên.",
      "Dự đoán trận được khoá trước giờ bóng lăn và không sửa sau đó; kết quả chấm theo 90 phút.",
      "Khi trích dẫn, xin ghi tên trang, đường dẫn và ngày xem, vì số liệu thay đổi trong ngày; tỉ số trận đang đá thường chậm 2 đến 5 phút.",
    ],
    aboutLine: "Trang là gì, ai làm, giới hạn hiện tại.", privacy: "Trang lưu gì trên máy người đọc.", disclaimer: "Giới hạn trách nhiệm; không phải lời khuyên cá cược hay đầu tư.",
    other: "English version", otherPath: "/llms.en.txt",
  },
  en: {
    summary: "A bilingual Vietnamese–English sports and finance data site. Every page keeps three layers apart: Data (from official sources), Model (probabilities the site computes itself, locked before kick-off and scored in public) and Mystic (sports only, for entertainment). The site shows no betting odds and gives no betting or investment advice.",
    data: "Data", method: "Method and reliability", facts: "What to know when citing", about: "About",
    league: (name: string, country: string) => `Table, fixtures, results and season forecast for the top division in ${country}.`,
    matchLeague: (name: string, country: string) => `Table, fixtures, results and match forecasts for ${name} (${country}).`,
    dataLeague: (name: string, country: string) => `Table, fixtures and results for ${name} (${country}); no forecast yet.`,
    cup: "The 36-team league-phase table, fixtures and each team's chances of going through.",
    index: "Strength ranking of European clubs on one shared scale, with uncertainty ranges.",
    finance: "Interest rates, inflation and exchange rates from the ECB, the New York Fed and the BLS, each with its date and source.",
    methodLine: "What each number means, what it is based on, where it is weak, and back-test results.",
    scoreboard: "Every locked prediction and its score after the match, against an even-guess baseline.",
    ledger: "Public append-only ledger of predictions, kept on GitHub.",
    glossary: "Short definitions with examples for forecasting, football and finance terms.",
    factList: [
      "Sources: football-data.org (fixtures, results, squads), Highlightly (match events, line-ups, match stats), Wikidata (profiles), ECB, Federal Reserve Bank of New York, BLS (finance).",
      "Probabilities on the site come from Radar AI, the site's forecasting system; they are not betting odds and not advice.",
      "Match predictions are locked before kick-off and never edited afterwards; scoring uses the 90-minute result.",
      "When citing, please give the site name, the URL and the date viewed: figures change during the day, and scores of matches in play usually run 2 to 5 minutes behind.",
    ],
    aboutLine: "What the site is, who runs it, current limits.", privacy: "What the site stores on the reader's device.", disclaimer: "Limits of liability; not betting or investment advice.",
    other: "Bản tiếng Việt", otherPath: "/llms.txt",
  },
} as const;

/** Tệp llms.txt: bản đồ ngắn của trang cho các công cụ AI, theo định dạng llmstxt.org (tiêu đề, tóm tắt, các mục liên kết kèm mô tả). */
export function llmsText(locale: Locale, sports = false): string {
  const x = TEXT[locale];
  const link = (title: string, path: string, note: string) => `- [${title}](${path.startsWith("http") ? path : SITE_URL + path}): ${note}`;
  return [
    `# ${SITE_NAME}`, "", `> ${x.summary}`, "",
    `## ${x.data}`,
    ...LEAGUES.map((l) => link(l.name[locale], leaguePath(locale, l.key), (l.key in LEAGUE_BACKTEST ? x.matchLeague : isFeatured(l.key) ? x.league : x.dataLeague)(l.name[locale], l.country[locale]))),
    ...(sports ? [link(SPORT_TEXT[locale].title, sportPath(locale), SPORT_TEXT[locale].hubDesc)] : []),
    link(CUP_NAME, CUP_PATH(locale), x.cup),
    link("Radar Index", INDEX_PATH(locale), x.index),
    link(locale === "vi" ? "Tài chính" : "Finance", financePath(locale), x.finance), "",
    `## ${x.method}`,
    link(locale === "vi" ? "Cách tính" : "How it works", methodPath(locale), x.methodLine),
    link(locale === "vi" ? "Bảng điểm dự đoán" : "Prediction scoreboard", scoreboardPath(locale), x.scoreboard),
    link(correctionsText(locale).title, correctionsPath(locale), correctionsText(locale).description),
    link(locale === "vi" ? "Sổ cái" : "Ledger", LEDGER_URL, x.ledger),
    link(locale === "vi" ? "Thuật ngữ" : "Glossary", glossaryPath(locale), x.glossary), "",
    `## ${x.facts}`, ...x.factList.map((f) => `- ${f}`), "",
    `## ${x.about}`,
    link(locale === "vi" ? "Giới thiệu" : "About", infoPath("about", locale), x.aboutLine),
    link(locale === "vi" ? "Quyền riêng tư" : "Privacy", infoPath("privacy", locale), x.privacy),
    link(locale === "vi" ? "Miễn trừ trách nhiệm" : "Disclaimer", infoPath("disclaimer", locale), x.disclaimer),
    link(x.other, x.otherPath, locale === "vi" ? "The same map in English." : "Cùng bản đồ này bằng tiếng Việt."), "",
  ].join("\n");
}
