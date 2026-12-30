import type { Match, Result, Standing } from "./football-view.ts";
import type { ScoreGrid } from "./score-grid.ts";
import type { Locale } from "./i18n.ts";
import { formatPeriod, MAX_GAP_DAYS, pointYearAgo, withUnit, type Indicator, type Point } from "./indicator-view.ts";
import type { LeagueKey } from "./leagues.ts";
import { percents, type Shares } from "./match-view.ts";
import { percent } from "./question-view.ts";

/**
 * Thẻ ảnh chia sẻ (ảnh hiện khi dán liên kết lên mạng xã hội). Ảnh được vẽ lúc dựng trang rồi phục vụ như tệp tĩnh:
 * máy chủ không vẽ ảnh khi có người mở, nên không tốn CPU của gói miễn phí.
 * Thẻ chỉ có lớp Mô hình, không có huy hiệu đội, không có kèo.
 */
export const CARD_SIZE = { width: 1200, height: 630 };
/** Đổi cách vẽ thì tăng số này để mọi ảnh có tên mới, mạng xã hội tải lại. */
export const CARD_VERSION = 1;
/** Chỉ vẽ thẻ cho trận quanh hôm nay; trận khác dùng thẻ của giải. */
export const CARD_WINDOW = { past_days: 4, ahead_days: 8 };
const DAY = 86_400_000;

export const inCardWindow = (m: Pick<Match, "kickoff_at">, now: number) => {
  const at = Date.parse(m.kickoff_at);
  return at >= now - CARD_WINDOW.past_days * DAY && at <= now + CARD_WINDOW.ahead_days * DAY;
};

export type MatchCard = {
  kind: "match";
  locale: Locale;
  league: string;
  home: string;
  away: string;
  /** Tỉ số khi trận đã xong, không thì rỗng. */
  score: { home: number; away: number } | null;
  when: string;
  /** Ba phần trăm chủ nhà, hoà, khách của mô hình đã khoá; rỗng khi chưa khoá. */
  shares: [number, number, number] | null;
  draw: string;
  caption: string;
  tagline: string;
};
export type LeagueCard = { kind: "league"; locale: Locale; title: string; subtitle: string; rows: { name: string; /** Độ dài thanh. */ percent: number; /** Chữ viết như trên trang: "<1%", ">99%". */ label: string }[]; caption: string; tagline: string };
export type SiteCard = { kind: "site"; locale: Locale; title: string; lines: string[]; tagline: string };
/** Thẻ của một đội: vị trí, điểm, số trận và năm kết quả gần nhất (cũ trước, mới sau). Chỉ là số liệu từ bảng xếp hạng, không có dự đoán. */
export type TeamCard = { kind: "team"; locale: Locale; league: string; name: string; stats: { label: string; value: string }[]; form: { letter: string; result: Result }[]; formLabel: string; caption: string; tagline: string };
/** Thẻ của một chỉ số tài chính: số mới nhất, số một năm trước và đường diễn biến. Chỉ là số đã công bố, không nhận định. */
export type FinanceCard = {
  kind: "finance"; locale: Locale; section: string; name: string; value: string; period: string; yearAgo: string | null;
  /** Các đoạn liền của đường diễn biến, toạ độ 0–1 (y = 1 là cao nhất). Đứt ở chỗ thiếu số như biểu đồ trên trang. */
  line: { x: number; y: number }[][]; range: string; source: string; tagline: string;
};
/** Ảnh bìa của bài gắn trận: bảng xác suất từng tỉ số. `cells[h][a]`: chủ nhà h bàn, khách a bàn. */
export type GridCard = { kind: "grid"; locale: Locale; league: string; title: string; when: string; cells: number[][]; bestLabel: string; best: string; rows: string; columns: string; tagline: string };
export type Card = MatchCard | LeagueCard | SiteCard | TeamCard | FinanceCard | GridCard;

const TEXT = {
  vi: {
    tagline: "Số liệu và Radar AI. Không kèo, không nhà cái.",
    draw: "Hoà",
    locked: "Radar AI, đã khoá trước giờ bóng lăn",
    lockedBefore: "Radar AI nói gì trước trận (đã khoá, chấm điểm công khai)",
    notLocked: "Dự đoán sẽ khoá trước giờ bóng lăn và được chấm điểm công khai",
    fullTime: "Kết quả chung cuộc",
    postponed: "Trận hoãn",
    unconfirmed: (day: string) => `Dự kiến ${day}, chưa chốt giờ`,
    finished: (day: string) => `Đã đá ngày ${day}`,
    when: (time: string, day: string) => `${time} ${day}, giờ Việt Nam`,
    titleOdds: "Khả năng vô địch theo Radar AI", questionOdds: "Xác suất theo Radar AI",
    finance: { section: "Chỉ số tài chính", yearAgo: (period: string, value: string) => `Một năm trước (${period}): ${value}`, range: (from: string, to: string) => `Từ ${from} tới ${to}`, source: (name: string) => `Nguồn: ${name}`, own: (names: string) => `Sports Finance Radar tính từ số của ${names}`, tagline: "Số đã công bố từ nguồn chính thức. Không phải khuyến nghị đầu tư." },
    team: { rank: "Hạng", points: "Điểm", played: "Trận", diff: "Hiệu số", form: "5 trận gần nhất", letters: { win: "T", draw: "H", loss: "B" }, caption: (season: string) => `Mùa ${season}. Sports Finance Radar tính từ kết quả các trận đã xong; dữ liệu trận: Football-Data.org.` },
    simulations: () => "Từ mô phỏng phần còn lại của mùa",
    site: ["Năm giải bóng đá hàng đầu châu Âu", "Dự đoán khoá trước trận, chấm điểm công khai", "Chỉ số kinh tế từ nguồn chính thức"],
    siteTitle: "Thể thao và tài chính bằng con số",
  },
  en: {
    tagline: "Data and models. No odds, no bookmakers.",
    draw: "Draw",
    locked: "Radar AI, locked before kick-off",
    lockedBefore: "What Radar AI said before the match (locked, scored in public)",
    notLocked: "The forecast is locked before kick-off and scored in public",
    fullTime: "Full-time result",
    postponed: "Postponed",
    unconfirmed: (day: string) => `Around ${day}, time to be confirmed`,
    finished: (day: string) => `Played on ${day}`,
    when: (time: string, day: string) => `${day}, ${time} UTC`,
    titleOdds: "Title chances, by Radar AI", questionOdds: "Probabilities from Radar AI",
    finance: { section: "Financial indicators", yearAgo: (period: string, value: string) => `A year earlier (${period}): ${value}`, range: (from: string, to: string) => `${from} to ${to}`, source: (name: string) => `Source: ${name}`, own: (names: string) => `Worked out by Sports Finance Radar from ${names} figures`, tagline: "Published figures from official sources. Not investment advice." },
    team: { rank: "Position", points: "Points", played: "Played", diff: "Goal diff.", form: "Last 5 matches", letters: { win: "W", draw: "D", loss: "L" }, caption: (season: string) => `${season} season. Worked out by Sports Finance Radar from finished matches; match data: Football-Data.org.` },
    simulations: () => "From simulations of the rest of the season",
    site: ["Europe's five leading football leagues", "Forecasts locked before kick-off, scored in public", "Economic indicators from official sources"],
    siteTitle: "Sport and finance in numbers",
  },
} as const;

const zone = (locale: Locale) => (locale === "vi" ? "Asia/Ho_Chi_Minh" : "UTC");
const tag = (locale: Locale) => (locale === "vi" ? "vi-VN" : "en-GB");
const dayOf = (locale: Locale, iso: string, timeZone = zone(locale)) =>
  new Intl.DateTimeFormat(tag(locale), locale === "vi" ? { timeZone, weekday: "long", day: "numeric", month: "numeric" } : { timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
const timeOf = (locale: Locale, iso: string) => new Intl.DateTimeFormat(tag(locale), { timeZone: zone(locale), hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

export function matchCard(locale: Locale, league: string, m: Match, names: { home: string; away: string }, model: Shares | null): MatchCard {
  const text = TEXT[locale];
  const done = m.status === "finished" && m.home_score !== null && m.away_score !== null;
  // Giờ chưa chốt là giờ tạm 00:00 UTC của nguồn: chỉ nói ngày, và lấy ngày theo UTC để không lệch sang hôm sau.
  const when = m.status === "postponed" || m.status === "cancelled" ? text.postponed
    : done ? text.finished(dayOf(locale, m.kickoff_at))
    : !m.kickoff_confirmed ? text.unconfirmed(dayOf(locale, m.kickoff_at, "UTC"))
    : text.when(timeOf(locale, m.kickoff_at), dayOf(locale, m.kickoff_at));
  const shares = model ? (percents([model.p_home, model.p_draw, model.p_away]) as [number, number, number]) : null;
  return {
    kind: "match", locale, league, home: names.home, away: names.away,
    score: done ? { home: m.home_score!, away: m.away_score! } : null,
    when, shares, draw: text.draw,
    caption: shares ? (done ? text.lockedBefore : text.locked) : done ? text.fullTime : text.notLocked,
    tagline: text.tagline,
  };
}

const GRID_TEXT = {
  vi: { best: "Tỉ số dễ xảy ra nhất", rows: (name: string) => `Hàng: số bàn của ${name}`, columns: (name: string) => `Cột: số bàn của ${name}` },
  en: { best: "Most likely score", rows: (name: string) => `Rows: ${name} goals`, columns: (name: string) => `Columns: ${name} goals` },
} as const;

/** Chỉ dựng từ bảng tỉ số của bản dự đoán đã khoá; giờ đá lấy đúng như thẻ trận. */
export function gridCard(match: MatchCard, grid: ScoreGrid): GridCard {
  const text = GRID_TEXT[match.locale];
  const { home, away } = grid.best;
  return {
    kind: "grid", locale: match.locale, league: match.league, title: `${match.home} – ${match.away}`, when: match.when, cells: grid.cells,
    bestLabel: text.best, best: `${home}–${away} · ${Math.round(grid.cells[home]![away]! * 100)}%`, rows: text.rows(match.home), columns: text.columns(match.away), tagline: match.tagline,
  };
}

const topRows = (odds: { name: string; p: number }[]): LeagueCard["rows"] =>
  [...odds].sort((a, b) => b.p - a.p || a.name.localeCompare(b.name)).slice(0, 4).map((o) => ({ name: o.name, percent: Math.round(o.p * 100), label: percent(o.p) }));

/** Bốn đội có khả năng vô địch cao nhất. Chưa có dự báo cả mùa thì không có thẻ giải. */
export function leagueCard(locale: Locale, league: string, season: string, odds: { name: string; title: number }[]): LeagueCard | null {
  const rows = topRows(odds.map((o) => ({ name: o.name, p: o.title })));
  if (rows.length === 0) return null;
  const text = TEXT[locale];
  return { kind: "league", locale, title: `${league} ${season}`, subtitle: text.titleOdds, rows, caption: text.simulations(), tagline: text.tagline };
}

/** Thẻ của một câu hỏi cả mùa (vào top 4, xuống hạng): đúng câu hỏi của trang và bốn đội có xác suất cao nhất. */
export function questionCard(locale: Locale, title: string, odds: { name: string; p: number }[]): LeagueCard | null {
  const rows = topRows(odds);
  if (rows.length === 0) return null;
  const text = TEXT[locale];
  return { kind: "league", locale, title, subtitle: text.questionOdds, rows, caption: text.simulations(), tagline: text.tagline };
}

/** Đội chưa đá trận nào thì không có thẻ riêng: trang đội dùng thẻ của giải. */
export function teamCard(locale: Locale, league: string, season: string, name: string, row: Pick<Standing, "rank" | "points" | "played" | "gf" | "ga" | "form">): TeamCard | null {
  if (row.played === 0) return null;
  const text = TEXT[locale].team;
  const diff = row.gf - row.ga;
  return {
    kind: "team", locale, league, name,
    stats: [{ label: text.rank, value: String(row.rank) }, { label: text.points, value: String(row.points) }, { label: text.played, value: String(row.played) }, { label: text.diff, value: diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : "0" }],
    form: row.form.map((result) => ({ letter: text.letters[result], result })), formLabel: text.form,
    caption: text.caption(season), tagline: TEXT[locale].tagline,
  };
}

/** Thẻ chỉ ghi tên nguồn cho gọn; câu ghi nguồn đầy đủ theo điều khoản nằm trên trang mà thẻ dẫn tới. */
/** Chuỗi dưới hai kỳ thì không có thẻ. `sources`: các nguồn gốc khi chỉ số do Sports Finance Radar tự tính. */
export function financeCard(locale: Locale, i: Indicator, points: Point[], sources: string[] = []): FinanceCard | null {
  if (points.length < 2) return null;
  const text = TEXT[locale].finance;
  const last = points.at(-1)!;
  const ago = pointYearAgo(points, MAX_GAP_DAYS[i.frequency]);
  const times = points.map((p) => Date.parse(p.period));
  const low = Math.min(...points.map((p) => p.value)), high = Math.max(...points.map((p) => p.value));
  const span = times.at(-1)! - times[0]! || 1;
  const line: FinanceCard["line"] = [];
  points.forEach((p, k) => {
    if (k === 0 || times[k]! - times[k - 1]! > MAX_GAP_DAYS[i.frequency] * 86_400_000) line.push([]);
    line.at(-1)!.push({ x: Number(((times[k]! - times[0]!) / span).toFixed(4)), y: Number((high === low ? 0.5 : (p.value - low) / (high - low)).toFixed(4)) });
  });
  return {
    kind: "finance", locale, section: text.section, name: locale === "vi" ? i.name_vi : i.name_en,
    value: withUnit(last.value, i, locale), period: formatPeriod(last.period, i.frequency, locale),
    yearAgo: ago ? text.yearAgo(formatPeriod(ago.period, i.frequency, locale), withUnit(ago.value, i, locale)) : null,
    line, range: text.range(formatPeriod(points[0]!.period, i.frequency, locale), formatPeriod(last.period, i.frequency, locale)),
    source: sources.length > 0 ? text.own(sources.join(locale === "vi" ? " và " : " and ")) : text.source(i.source.name), tagline: text.tagline,
  };
}

export const siteCard = (locale: Locale): SiteCard => ({ kind: "site", locale, title: TEXT[locale].siteTitle, lines: [...TEXT[locale].site], tagline: TEXT[locale].tagline });

/** Dấu vân tay của nội dung thẻ (FNV-1a 32 bit): nội dung đổi thì tên tệp đổi, mạng xã hội không giữ ảnh cũ. */
export function cardHash(card: Card): string {
  let h = 0x811c9dc5;
  for (const ch of `${CARD_VERSION}:${JSON.stringify(card)}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Danh sách ảnh đã vẽ trong lần dựng trang này: khoá là mã trận hoặc mã giải, giá trị là dấu vân tay theo từng ngôn ngữ. */
export type CardManifest = { /** Câu hỏi vào top 4, xuống hạng. */ questions?: Record<string, Partial<Record<Locale, string>>>; grids?: Record<string, Partial<Record<Locale, string>>>; matches: Record<string, Partial<Record<Locale, string>>>; leagues: Record<string, Partial<Record<Locale, string>>>; teams?: Record<string, Partial<Record<Locale, string>>>; indicators?: Record<string, Partial<Record<Locale, string>>>; site: Partial<Record<Locale, string>> };
export const EMPTY_MANIFEST: CardManifest = { matches: {}, leagues: {}, site: {} };
export const CARD_DIR = "/the";
export const cardFile = (locale: Locale, name: string, hash: string) => `${CARD_DIR}/${locale}/${name}-${hash}.png`;

/** Giải có thẻ riêng: các giải trong nước và Champions League. */
export type CardLeague = LeagueKey | "champions-league";
/** Ảnh cho một trang: thẻ của trận hoặc của đội, không có thì thẻ của giải, không có nữa thì thẻ chung của trang. null = chưa vẽ ảnh nào. */
export function cardImage(manifest: CardManifest, locale: Locale, target: { match?: number; team?: number; league?: CardLeague; indicator?: string; grid?: number; question?: number } = {}): string | null {
  // Bản đồ tỉ số chỉ trả khi được hỏi đúng nó, không lùi về ảnh khác.
  if (target.grid !== undefined) { const grid = manifest.grids?.[String(target.grid)]?.[locale]; return grid ? cardFile(locale, `ti-so-${target.grid}`, grid) : null; }
  const match = target.match === undefined ? undefined : manifest.matches[String(target.match)]?.[locale];
  if (match) return cardFile(locale, `tran-${target.match}`, match);
  const question = target.question === undefined ? undefined : manifest.questions?.[String(target.question)]?.[locale];
  if (question) return cardFile(locale, `cau-hoi-${target.question}`, question);
  const indicator = target.indicator === undefined ? undefined : manifest.indicators?.[target.indicator]?.[locale];
  if (indicator) return cardFile(locale, `chi-so-${target.indicator}`, indicator);
  const team = target.team === undefined ? undefined : manifest.teams?.[String(target.team)]?.[locale];
  if (team) return cardFile(locale, `doi-${target.team}`, team);
  const league = target.league === undefined ? undefined : manifest.leagues[target.league]?.[locale];
  if (league) return cardFile(locale, `giai-${target.league}`, league);
  const site = manifest.site[locale];
  return site ? cardFile(locale, "trang", site) : null;
}
