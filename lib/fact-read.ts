import type { Fact, FactState } from "./fact-suggest.ts";
import type { Locale } from "./i18n.ts";
import { percents, type Shares } from "./match-view.ts";

/**
 * Đọc hiểu một dòng dữ kiện do người viết tự đặt nhãn ("Brentford trên bảng xếp hạng": "thứ 6, 25 điểm sau 16 trận") rồi so từng con số với số của trang.
 * Chỉ kết luận khi chắc nhãn nói về con số nào; không chắc thì trả null để người duyệt tự đối chiếu. Hàm thuần.
 */
type Tally = { won: number; drawn: number; lost: number };
export type SideNumbers = {
  /** Mọi cách gọi đội trong bài. */ names: string[];
  rank: number | null; played: number; points: number; goals_for: number; goals_against: number; home: Tally; away: Tally;
  /** Kết quả trong mùa, mới nhất trước: số bàn ghi và thủng lưới. */ results: [number, number][];
  /** Số ngày nghỉ trước trận, chỉ tính các trận của giải này. */ rest: number | null;
};
type Rated = { rating: number; sd: number };
export type Forecast = Shares & { scoreline: { home: number; away: number; p: number }[]; expected_goals?: { home: number; away: number }; ratings?: { home: Rated; away: Rated } };
/** Các con số của trang tại một thời điểm. `sides`: chủ nhà rồi đội khách, hoặc một đội. Trận cúp không có bảng xếp hạng: `table` là false. */
export type SiteNumbers = { kickoff_at: string | null; sides: SideNumbers[]; table: boolean; forecast: Forecast | null };

const plain = (s: string) => s.normalize("NFC").toLowerCase();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Từ đầu tên không đủ để chỉ một đội. */
const GENERIC = new Set(["club", "real", "sporting", "athletic", "olympique", "stade", "racing", "borussia", "sport", "atlético", "atletico", "manchester", "west", "crystal", "aston", "eintracht", "bayer", "union", "inter", "deportivo", "celta", "royal", "football"]);
export function namesOf(team: { name: string; short_name: string }): string[] {
  const first = team.name.split(/\s+/)[0]!;
  return [...new Set([team.name, team.short_name, ...(first.length >= 5 && !GENERIC.has(plain(first)) ? [first] : [])])];
}

/** Vị trí đầu tiên mỗi đội được nhắc trong nhãn; -1 khi không nhắc. */
function placeOf(label: string, side: SideNumbers): number {
  const at = side.names.map((n) => label.search(new RegExp(`(?<![\\p{L}\\d])${escape(plain(n))}(?![\\p{L}\\d])`, "u"))).filter((i) => i >= 0);
  return at.length ? Math.min(...at) : -1;
}

const COUNT: Record<string, number> = { một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const countOf = (word: string) => COUNT[word] ?? (Number(word) || null);

type Token = { at: number; text: string };
const tokensOf = (value: string): Token[] => [...value.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => ({ at: m.index, text: m[0] }));
/** Con số đúng của từng chỗ trong giá trị: vị trí → các cách viết được nhận, cách đầu tiên là cách trang đang hiện. */
type Expected = Map<number, string[]>;

const fixed = (x: number, digits: number, locale: Locale) => x.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = (x: number, locale: Locale) => [...new Set([Math.round(x).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB"), String(Math.round(x))])];
const rounded = (p: number) => String(Math.round(p * 100));

/** Giá trị là một dãy số theo đúng thứ tự `want`; số nằm trong ngoặc không tính vào dãy. null khi số lượng không khớp: có thể nhãn nói chuyện khác. */
function inOrder(value: string, want: (string[] | null)[]): Expected | null {
  const bare = value.replace(/\([^)]*\)/g, (s) => " ".repeat(s.length)), list = tokensOf(bare);
  if (list.length !== want.length) return null;
  return new Map(list.flatMap((t, i) => (want[i] ? [[t.at, want[i]!] as const] : [])));
}
/** Các cụm "25 điểm", "sau 16 trận": mỗi cụm một con số. */
function phrases(value: string, list: [RegExp, string][]): Expected | null {
  const out: Expected = new Map(), low = plain(value);
  for (const [re, want] of list) {
    const m = low.match(re);
    if (m?.index !== undefined) out.set(m.index + m[0].indexOf(m[1]!), [want]);
  }
  return out.size ? out : null;
}

const WDL = /(thắng, hoà, thua|thắng, hòa, thua|wins?, draws?, (?:loss|losses|defeats)|won, drawn, lost)/;
const RECENT = /(\d+|\p{L}+) (?:trận gần (?:nhất|đây)|(?:most recent|recent|last) (?:games|matches))|(?:last|past) (\d+|\p{L}+)(?: (?:games|matches))?/u;
const tally = (list: readonly [number, number][]): Tally => ({ won: list.filter(([f, a]) => f > a).length, drawn: list.filter(([f, a]) => f === a).length, lost: list.filter(([f, a]) => f < a).length });

function expect(fact: Fact, n: SiteNumbers, locale: Locale): Expected | null {
  const label = plain(fact.label), { value } = fact;
  const order = n.sides.map((side, i) => ({ side, i, at: placeOf(label, side) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  const list = label.includes(":") ? label.slice(label.indexOf(":") + 1) : "";
  const f = n.forecast, one = order.length === 1 ? order[0]!.side : null;
  const both = n.sides.length === 2 && order.length === 2;
  const each = (pick: (s: SideNumbers) => string[] | null) => (order.length > 0 ? inOrder(value, order.map((x) => pick(x.side))) : null);

  // Giờ đá: chỉ đọc khi nhãn nói rõ múi giờ.
  if (/^(giờ đá|giờ bóng lăn|kick-?off)/.test(label) && n.kickoff_at) {
    const zone = /việt nam|vietnam/.test(label) ? 7 : /utc|gmt/.test(label) ? 0 : null;
    const m = value.match(/^\s*(\d{1,2}):(\d{2}),? (?:ngày )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*$/);
    if (zone === null || !m) return null;
    const d = new Date(Date.parse(n.kickoff_at) + zone * 3_600_000), pad = (x: number) => [...new Set([String(x), String(x).padStart(2, "0")])];
    const hour = pad(d.getUTCHours()).reverse(), minute = [String(d.getUTCMinutes()).padStart(2, "0")];
    return inOrder(value, [hour, minute, pad(d.getUTCDate()), pad(d.getUTCMonth() + 1), ...(m[5] ? [[String(d.getUTCFullYear())]] : [])]);
  }

  // --- Dự đoán đã khoá ---
  if (f && n.sides.length === 2) {
    const shares = [f.p_home, f.p_draw, f.p_away], shown = percents(shares);
    const pct = (k: number) => [...new Set([String(shown[k]), rounded(shares[k]!)])];
    const spot = (x: { i: number }) => (x.i === 0 ? 0 : 2);
    const draw = label.search(/(?<!\p{L})(hoà|hòa|draw)(?!\p{L})/u);
    if (/^(xác suất|probabilit|chance)/.test(label) && both && draw >= 0 && list) {
      const cells = [...order.map((x) => ({ at: x.at, k: spot(x) })), { at: draw, k: 1 }].sort((a, b) => a.at - b.at);
      return inOrder(value, cells.map((c) => pct(c.k)));
    }
    if (one && /^(khả năng|xác suất) .*không thắng|(fail(?:ing)? to win|not winning|avoid(?:ing)? defeat by)/.test(label) && !/avoid/.test(label)) {
      const k = spot(order[0]!);
      return inOrder(value, [[...new Set([rounded(1 - shares[k]!), ...pct(k).map((p) => String(100 - Number(p)))])]]);
    }
    if (/^(tỉ số|tỷ số|(?:most likely )?scores?|scorelines?).*(dễ xảy ra|likely)/.test(label) || /^most likely scores?/.test(label)) {
      const cells = list.split(/[,;]/).map((cell) => {
        const m = cell.match(/(\d+)\s*[–-]\s*(\d+)/);
        if (!m) return null;
        const a = Number(m[1]), b = Number(m[2]);
        // "Brentford thắng 2–1" viết bàn của đội thắng trước, dù đội đó là khách.
        const winner = /thắng|win|beat/.test(cell) ? n.sides.findIndex((s) => placeOf(cell, s) >= 0) : -1;
        const home = winner === 1 ? Math.min(a, b) : winner === 0 ? Math.max(a, b) : a, away = winner === 1 ? Math.max(a, b) : winner === 0 ? Math.min(a, b) : b;
        const hit = f.scoreline.find((s) => s.home === home && s.away === away);
        return hit ? [rounded(hit.p)] : null;
      });
      return cells.every((c) => c !== null) ? inOrder(value, cells) : null;
    }
    if (/^(bàn kỳ vọng|expected goals)/.test(label) && both && f.expected_goals) return inOrder(value, order.map((x) => [fixed(x.i === 0 ? f.expected_goals!.home : f.expected_goals!.away, 1, locale)]));
    if (f.ratings && /radar index/.test(label)) {
      const { home, away } = f.ratings;
      if (/chênh lệch|khoảng cách|gap|difference/.test(label)) return phrases(value, [[/^\s*(\d+)/, String(Math.abs(home.rating - away.rating))]]);
      if (/^radar index\s*:/.test(label) && both) {
        const each2 = order.map((x) => (x.i === 0 ? home : away));
        return value.includes("±") ? inOrder(value, each2.flatMap((r) => [whole(r.rating, locale), [String(r.sd)]])) : inOrder(value, each2.map((r) => whole(r.rating, locale)));
      }
    }
  }

  // --- Bảng xếp hạng và kết quả trong mùa ---
  if (!n.table || n.sides.some((s) => s.played === 0)) return null;
  if (one && /bảng xếp hạng|league table|standings/.test(label)) return phrases(value, [
    ...(one.rank === null ? [] : [[/(?:thứ|hạng) (\d+)/, String(one.rank)], [/(\d+)(?:st|nd|rd|th)\b/, String(one.rank)]] as [RegExp, string][]),
    [/(\d+) (?:điểm|points)/, String(one.points)], [/(?:sau|after|from) (\d+) (?:trận|games|matches)/, String(one.played)],
    [/(\d+) (?:bàn thắng|goals scored)/, String(one.goals_for)], [/(\d+) (?:bàn thua|goals conceded)/, String(one.goals_against)],
  ]);
  if (one && WDL.test(label)) {
    const recent = label.match(RECENT), venue = /sân nhà|at home/.test(label) ? one.home : /sân khách|away/.test(label) ? one.away : null;
    const size = recent ? countOf((recent[1] ?? recent[2])!) : null;
    // Vừa sân nhà vừa "năm trận gần nhất" thì không chắc là nói phạm vi nào.
    const t = venue && !recent ? venue : !venue && size && one.results.length >= size ? tally(one.results.slice(0, size)) : null;
    if (!t) return null;
    const out = inOrder(value, [[String(t.won)], [String(t.drawn)], [String(t.lost)]]);
    const total = value.match(/\((\d+) (?:trận|games|matches)\)/);
    if (out && total) out.set(total.index! + 1, [String(t.won + t.drawn + t.lost)]);
    return out;
  }
  if (/^(số trận thắng|wins) (trong|in)/.test(label) && list) {
    const recent = label.match(RECENT), size = recent ? countOf((recent[1] ?? recent[2])!) : null;
    return size && n.sides.every((s) => s.results.length >= size) ? each((s) => [String(tally(s.results.slice(0, size)).won)]) : null;
  }
  if (/^(bàn thắng – bàn thua|goals for – against|goals scored – conceded)\s*:/.test(label)) return order.length ? inOrder(value, order.flatMap((x) => [[String(x.side.goals_for)], [String(x.side.goals_against)]])) : null;
  if (/^(ngày nghỉ|rest days|days of rest)/.test(label)) return each((s) => (s.rest === null ? null : [String(s.rest)]));
  if (one && /bất bại.*liên tiếp|unbeaten (run|in a row)/.test(label)) {
    const stop = one.results.findIndex(([s, c]) => s < c);
    return inOrder(value, [[String(stop === -1 ? one.results.length : stop)]]);
  }
  if (n.sides.length === 2 && /^khoảng cách( điểm)? giữa hai đội|points gap between the (two )?(teams|sides)/.test(label)) {
    const [a, b] = n.sides as [SideNumbers, SideNumbers], gap = String(Math.abs(a.points - b.points));
    return /điểm|points/.test(label) ? inOrder(value, [[gap]]) : phrases(value, [[/(\d+) (?:điểm|points)/, gap]]);
  }
  return null;
}

/** Chữ đi kèm số mà bộ đọc hiểu trọn; còn chữ nào ngoài đây thì chỉ kết luận phần số. */
const KNOWN = /thứ|hạng|điểm|sau|trận|bàn thắng|bàn thua|ngày|points|after|from|games|matches|goals scored|goals conceded|(?<=\d)(?:st|nd|rd|th)\b/giu;

/** null: không hiểu nhãn. `part`: số đã khớp nhưng dòng còn chữ hoặc số khác mà máy không kiểm được. */
export function readFact(fact: Fact, numbers: SiteNumbers, locale: Locale): FactState | null {
  const want = expect(fact, numbers, locale);
  if (!want || want.size === 0) return null;
  const all = tokensOf(fact.value);
  let now = "", from = 0, wrong = false;
  for (const t of all) {
    const ok = want.get(t.at), good = !ok || ok.includes(t.text);
    now += fact.value.slice(from, t.at) + (good ? t.text : ok[0]);
    from = t.at + t.text.length;
    wrong ||= !good;
  }
  now += fact.value.slice(from);
  if (wrong) return { state: "drift", now };
  const rest = fact.value.replace(/\d+(?:[.,]\d+)*/g, (s) => "0".repeat(s.length)).replace(KNOWN, "");
  return { state: all.every((t) => want.has(t.at)) && !/\p{L}/u.test(rest) ? "match" : "part" };
}
