/** Một kết quả tra kho tri thức (hàm `search_kb`) và cách trình bày nó trong biểu mẫu soạn bài. Hàm thuần. */
export type KbHit = {
  id: number; slug: string; lang: string; kind: "rule" | "glossary" | "method" | "insight" | "history";
  title: string; body: string; tags: string[]; confidence: "high" | "medium" | "low"; status: "draft" | "reviewed" | "published" | "deprecated";
  source_title: string | null; source_authors: string | null; source_year: number | null; locator: string | null;
};

export type KbAction = "review" | "publish" | "unpublish" | "deprecate";

export const KB_KIND: Record<KbHit["kind"], string> = { rule: "Điều lệ", glossary: "Thuật ngữ", method: "Phương pháp", insight: "Nhận định", history: "Lịch sử" };
export const KB_CONFIDENCE: Record<KbHit["confidence"], string> = { high: "Độ tin cao", medium: "Độ tin trung bình", low: "Độ tin thấp" };

/** Dòng dẫn nguồn để người viết ghi vào bài: "Tên nguồn (tác giả, năm), nơi dẫn". Mục không có nguồn thì rỗng. */
export function citation(h: Pick<KbHit, "source_title" | "source_authors" | "source_year" | "locator">): string {
  if (!h.source_title) return "";
  const who = [h.source_authors, h.source_year].filter((x) => x !== null && x !== "").join(", ");
  return `${h.source_title}${who ? ` (${who})` : ""}${h.locator ? `, ${h.locator}` : ""}`;
}

/** Lời nhắc khi mục chưa qua duyệt: người viết vẫn tra được nhưng phải biết nó chưa được ai kiểm. */
export const kbCaution = (h: Pick<KbHit, "status" | "confidence">): string | null =>
  h.status === "draft" ? "Mục nháp, chưa ai duyệt: đối chiếu nguồn trước khi dùng." : h.confidence === "low" ? "Độ tin thấp: chỉ dùng khi có nguồn thứ hai." : null;

/** Một mục đã đăng trên trang Kiến thức công khai. */
export type KbEntry = Pick<KbHit, "slug" | "kind" | "title" | "body" | "tags" | "confidence" | "locator"> & {
  lang: "vi" | "en"; /** Slug của cùng mục ở ngôn ngữ kia, nếu có. */ twin_slug: string | null; updated_at: string; valid_from: string | null; valid_to: string | null;
  source: { title: string; authors: string | null; year: number | null; url: string | null; kind: "book" | "report" | "paper" | "official" | "own" } | null;
};

/**
 * Địa chỉ chính tắc và bản ngôn ngữ kia của một mục. Chỉ khai bản kia khi nó đang đăng (`otherSlugs` là các slug đã đăng ở ngôn ngữ kia),
 * để nút đổi ngôn ngữ và hreflang không dẫn tới trang 404.
 */
export function kbEntryAlternates(e: Pick<KbEntry, "lang" | "slug" | "twin_slug">, otherSlugs: ReadonlySet<string>) {
  const canonical = kbPath(e.lang, e.slug), other = e.lang === "vi" ? "en" : "vi";
  if (!e.twin_slug || !otherSlugs.has(e.twin_slug)) return { canonical };
  const paths = { [e.lang]: canonical, [other]: kbPath(other, e.twin_slug) } as Record<"vi" | "en", string>;
  return { canonical, languages: { ...paths, "x-default": paths.vi } };
}

const KB_ROOT = { vi: "/vi/kien-thuc", en: "/en/knowledge" } as const;
export const kbPath = (locale: "vi" | "en", slug?: string) => (slug ? `${KB_ROOT[locale]}/${slug}` : KB_ROOT[locale]);
export const kbAlternates = (locale: "vi" | "en") => ({ canonical: kbPath(locale), languages: { vi: kbPath("vi"), en: kbPath("en"), "x-default": kbPath("vi") } });

/** Thứ tự nhóm trên trang: điều rút ra từ số liệu trước, rồi cách làm, điều lệ, lịch sử, thuật ngữ. */
export const KB_KINDS: KbHit["kind"][] = ["insight", "method", "rule", "history", "glossary"];

export const KB_TEXT = {
  vi: {
    title: "Kiến thức", metaTitle: "Kiến thức bóng đá và dự báo, có dẫn nguồn", description: "Những điều Sports Finance Radar rút ra từ số liệu và từ tài liệu đã đọc, mỗi mục có nguồn dẫn và mức độ tin.",
    lead: "Mỗi mục là một điều đã được kiểm: tự đo trên số liệu của trang, hoặc ghi lại từ một tài liệu có tên. Mục nào cũng nói rõ nguồn và mức độ tin, và được sửa khi có bằng chứng mới.",
    empty: "Các mục đầu tiên đang được duyệt và sẽ có ở đây sớm.",
    kind: { insight: "Rút ra từ số liệu", method: "Phương pháp", rule: "Điều lệ", history: "Lịch sử", glossary: "Thuật ngữ" },
    confidence: { high: "Độ tin cao", medium: "Độ tin trung bình", low: "Độ tin thấp" },
    confidenceNote: { high: "Cỡ mẫu lớn hoặc nguồn chính thức; kết luận khó đổi.", medium: "Có bằng chứng nhưng cỡ mẫu còn vừa phải; có thể đổi khi có thêm số liệu.", low: "Mới là dấu hiệu ban đầu; cần thêm nguồn trước khi tin." },
    source: "Nguồn", own: "Số liệu và phép đo của Sports Finance Radar", updated: "Cập nhật", valid: "Áp dụng", from: "từ", to: "tới", topics: "Chủ đề", related: "Cùng chủ đề", reading: "Đọc thêm để hiểu con số", sport: "Luật và thể thức",
  },
  en: {
    title: "Knowledge", metaTitle: "Football and forecasting knowledge, with sources", description: "What Sports Finance Radar has learned from data and from named sources, each entry with its source and a confidence level.",
    lead: "Each entry is something that has been checked: measured on this site's own data, or noted from a named source. Every entry states its source and how confident we are, and is revised when new evidence arrives.",
    empty: "The first entries are under review and will appear here soon.",
    kind: { insight: "From the data", method: "Method", rule: "Rules", history: "History", glossary: "Glossary" },
    confidence: { high: "High confidence", medium: "Medium confidence", low: "Low confidence" },
    confidenceNote: { high: "Large sample or official source; unlikely to change.", medium: "Supported by evidence but on a moderate sample; may change with more data.", low: "An early signal only; needs another source before relying on it." },
    source: "Source", own: "Sports Finance Radar's own data and measurements", updated: "Updated", valid: "Applies", from: "from", to: "to", topics: "Topics", related: "Same topic", reading: "Background to these numbers", sport: "Rules and formats",
  },
} as const;

/** Mục khác có chung chủ đề, nhiều thẻ trùng hơn lên trước. */
export function relatedEntries<T extends Pick<KbEntry, "slug" | "tags">>(entry: T, all: readonly T[], limit = 4): T[] {
  const mine = new Set(entry.tags.map((t) => t.toLowerCase()));
  return all
    .filter((e) => e.slug !== entry.slug)
    .map((e) => ({ e, n: e.tags.filter((t) => mine.has(t.toLowerCase())).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
    .map((x) => x.e);
}

/** Từ khoá trong tiêu đề và tóm tắt của bài tài chính, mỗi nhóm dẫn tới một thẻ của kho tri thức. */
export const FINANCE_TOPICS: readonly (readonly [RegExp, string])[] = [
  [/lãi suất|interest rate|€str|estr|euribor|lợi suất|yield/i, "lãi suất"],
  [/lạm phát|inflation|giá tiêu dùng|cpi|hicp/i, "lạm phát"],
  [/tỉ giá|tỷ giá|exchange rate|eur\/usd|usd\/|đồng euro|đô la/i, "tỉ giá"],
  [/\becb\b|ngân hàng trung ương châu âu|european central bank/i, "ECB"],
  [/\bfed\b|cục dự trữ liên bang|federal reserve|fomc/i, "Fed"],
  [/\bsofr\b|\bobfr\b|repo/i, "SOFR"],
];

/** Chủ đề kho tri thức cho một bài tài chính, suy ra từ chữ người viết đã gõ. Không khớp gì thì trả về mảng rỗng. */
export const financeTopics = (text: string): string[] => FINANCE_TOPICS.filter(([re]) => re.test(text)).map(([, tag]) => tag);

/** Fold thẻ để so: không phân biệt hoa thường và dấu, giống `kb_fold` trong cơ sở dữ liệu. */
const foldTag = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();

/**
 * Chủ đề mà CMS tự gợi ý nhưng kho chưa có mục dùng được (mục lỗi thời không tính). Đây là danh sách việc nạp kho tiếp theo:
 * bài chạm tới một chủ đề ở đây thì người viết không được gợi ý gì.
 */
export function kbGaps(topics: readonly string[], entries: readonly { tags: readonly string[]; status: string }[]): string[] {
  const have = new Set(entries.filter((e) => e.status !== "deprecated").flatMap((e) => e.tags.map(foldTag)));
  return [...new Set(topics)].filter((t) => !have.has(foldTag(t)));
}

/** Nguồn chỉ cho dùng phi thương mại: mục từ nguồn này nên giữ nội bộ khi trang có quảng cáo. */
export const internalOnly = (licenceNote: string | null): boolean => /phi thương mại|non-?commercial|\bNC\b/i.test(licenceNote ?? "");

/** Nhãn trạng thái của một mục kho trong CMS. */
export const KB_STATUS = { draft: "Nháp", reviewed: "Đã duyệt", published: "Đang công khai", deprecated: "Lỗi thời" } as const;

/**
 * Các mục đáng đọc thêm cho một trang. Mỗi chủ đề (thẻ tiếng Việt) góp nhiều nhất một mục, để ba mục nói ba chuyện khác nhau:
 * `specific` là điều riêng của trang, giữ đúng thứ tự; `general` là nền chung, được xoay theo `seed` (ví dụ số của trận).
 * Trong một chủ đề, mục được chọn cũng xoay theo `seed`, nên các trang khác nhau dẫn tới các mục khác nhau. Mục điều lệ không tính.
 * `avoid`: thẻ của các mục không hợp với trang này (ví dụ "sân trung lập" ở một trận giải vô địch).
 */
export function readingFor<T extends Pick<KbEntry, "slug" | "kind" | "tags">>(entries: readonly T[], specific: readonly string[], general: readonly string[], locale: "vi" | "en", seed: number, limit = 3, avoid: readonly string[] = []): T[] {
  const skip = avoid.map((t) => foldTag(topicIn(t, locale)));
  const spin = (text: string) => ([...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, seed >>> 0) * 2654435761) >>> 0;
  const topics = [...new Set([...specific, ...general.toSorted((a, b) => spin(a) - spin(b))])];
  const pool = entries.filter((e) => e.kind !== "rule" && !e.tags.some((t) => skip.includes(foldTag(t)))).toSorted((a, b) => spin(a.slug) - spin(b.slug));
  const out: T[] = [];
  for (const topic of topics) {
    const tag = foldTag(topicIn(topic, locale));
    const pick = pool.find((e) => !out.includes(e) && e.tags.some((t) => foldTag(t) === tag));
    if (pick) out.push(pick);
    if (out.length === limit) break;
  }
  return out;
}

/** Thẻ kho tri thức tiếng Việt và thẻ tiếng Anh tương ứng. Mục tiếng Anh mang thẻ tiếng Anh vì thẻ hiện ra cho người đọc. */
export const TOPIC_EN: Record<string, string> = {
  "sân nhà": "home advantage", "ngày nghỉ": "rest days", "lịch thi đấu": "fixtures", "may rủi": "luck", "Radar AI": "Radar AI", "phòng ngự": "defence", "tấn công": "attack",
  "phong độ": "form", "hoà": "draws", "hiệu chuẩn": "calibration", "Brier": "Brier", "giới hạn": "limits", "dữ liệu": "data", "lãi suất": "interest rates", "lạm phát": "inflation",
  "tỉ giá": "exchange rates", "ECB": "ECB", "Fed": "Fed", "SOFR": "SOFR", "điều lệ": "rules", "xếp hạng": "standings", "sân trung lập": "neutral venue",
  "thể thức": "format", "luật thi đấu": "laws of the game", "bóng đá": "football", "bóng rổ": "basketball", "bóng chuyền": "volleyball", "khúc côn cầu": "ice hockey", "bóng bầu dục Mỹ": "American football", "bóng chày": "baseball", "bóng ném": "handball", "số liệu": "statistics", "thay người": "substitutions", "hiệp phụ": "extra time",
};
/** Chủ đề (thẻ tiếng Việt) ở ngôn ngữ của mục kho cần tìm. Thẻ chưa có bản dịch thì giữ nguyên. */
export const topicIn = (topic: string, locale: string): string => (locale === "en" ? TOPIC_EN[topic] ?? topic : topic);

/**
 * Mục kho cho trang môn và trang giải ở mục Thể thao: mục điều lệ của giải đứng đầu, rồi mục khác mang tên giải, rồi mục chung của môn.
 * Mục mang tên giải khác thì bỏ, để trang NBA không dẫn sang điều lệ của giải khác. `names` là tên mọi giải của môn, kể cả giải đang xem.
 * Giải có bộ luật riêng (NBA, WNBA) bỏ cả mục chỉ nói luật FIBA.
 */
const OWN_RULES = new Set(["nba", "wnba"]);
const FIBA_ONLY = new Set(["luat fiba", "fiba rules"]);
/** Bài nhập môn, theo thứ tự nên đọc: luôn đứng đầu nhóm luật chung của môn, để bài đăng sau không đẩy chúng ra khỏi khối. */
const STARTERS = [
  "bong-da-90-phut-va-bu-gio", "football-ninety-minutes-and-added-time",
  "bong-ro-fiba-bon-hiep-muoi-phut", "bong-ro-24-giay-va-14-giay",
  "fiba-basketball-four-ten-minute-quarters", "basketball-24-seconds-and-the-14-second-reset",
  "bong-chuyen-diem-set-va-tran", "bong-chuyen-thay-nguoi-libero-va-hoi-y",
  "volleyball-points-sets-and-matches", "volleyball-three-touches-substitutions-and-the-libero",
  "khuc-con-cau-ba-hiep-va-cach-ghi-ban", "khuc-con-cau-hiep-phu-luan-luu-viet-vi-nhl", "ice-hockey-three-periods-and-scoring", "nhl-overtime-shootout-offside-and-icing",
  "bong-bau-duc-my-bon-hiep-va-cach-tinh-diem", "bong-bau-duc-my-bon-luot-tan-cong-va-hiep-phu-nfl", "american-football-four-quarters-and-scoring", "nfl-four-downs-and-overtime",
  "bong-chay-chin-hiep-va-cach-ghi-diem", "bong-chay-hiep-phu-va-dong-ho-nem-bong", "baseball-nine-innings-and-how-runs-score", "mlb-extra-innings-and-the-pitch-timer",
  "cricket-t20-dien-ra-the-nao", "cricket-doc-ti-so-va-super-over", "t20-cricket-how-a-match-works", "cricket-reading-a-score-and-the-super-over",
  "bong-nem-tran-dau-va-cach-ghi-ban", "bong-nem-hai-phut-the-va-nem-7-met", "handball-how-a-match-works-and-scoring", "handball-suspensions-cards-and-seven-metre-throws",
  "rugby-tran-dau-va-cach-tinh-diem", "rugby-chuyen-bong-the-scrum-va-lineout", "rugby-how-a-match-works-and-scoring", "rugby-forward-passes-cards-scrum-and-lineout",
];
const starter = (slug: string) => { const i = STARTERS.indexOf(slug); return i < 0 ? STARTERS.length : i; };
export function sportReading<T extends Pick<KbEntry, "slug" | "tags">>(entries: readonly T[], sport: string, league: string | null, names: readonly string[], limit = 6): T[] {
  const want = foldTag(sport), mine = league === null ? null : foldTag(league), all = new Set(names.map(foldTag));
  const scored = entries.map((e) => ({ e, tags: e.tags.map(foldTag) })).filter(({ tags }) => tags.includes(want) && (mine === null || tags.includes(mine) || !tags.some((t) => all.has(t) || (OWN_RULES.has(mine) && FIBA_ONLY.has(t)))));
  // Trang môn (không xem riêng giải nào): luật chung đứng trước, điều lệ của từng giải đã có ở trang giải.
  const weight = (tags: string[]) => (mine === null ? (tags.some((t) => all.has(t)) ? 0 : 1) : !tags.includes(mine) ? 0 : tags.includes("dieu le") || tags.includes("rules") ? 2 : 1);
  return scored.toSorted((a, b) => weight(b.tags) - weight(a.tags) || starter(a.e.slug) - starter(b.e.slug)).slice(0, limit).map((x) => x.e);
}

/** Mục có thẻ "điều lệ" (hoặc "rules"), khác với mục chỉ nói thể thức. */
export const isRanking = (e: Pick<KbEntry, "tags">, locale: "vi" | "en"): boolean => e.tags.some((t) => foldTag(t) === foldTag(topicIn("điều lệ", locale)));

/** Mục điều lệ xếp hạng của một giải trong các mục đã đăng: loại "rule", có thẻ "điều lệ" (hoặc "rules") và thẻ là tên giải ở ngôn ngữ đó. Giải chưa có mục điều lệ thì lấy mục "thể thức" của giải. */
export function rulesEntry<T extends Pick<KbEntry, "kind" | "tags">>(entries: readonly T[], leagueName: string, locale: "vi" | "en" = "vi"): T | null {
  const want = foldTag(leagueName), mine = entries.filter((e) => e.kind === "rule" && e.tags.some((t) => foldTag(t) === want));
  return mine.find((e) => isRanking(e, locale)) ?? mine.find((e) => e.tags.some((t) => foldTag(t) === foldTag(topicIn("thể thức", locale)))) ?? null;
}
