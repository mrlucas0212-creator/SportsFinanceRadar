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
  /** Cùng các trận với `results`, kèm ngày đá và sân: để kiểm câu kể phong độ. */ games?: Game[];
};
/** Một trận theo góc nhìn của một đội: bàn ghi, bàn thua, ngày đá, có đá sân nhà không. */
export type Game = { f: number; a: number; at: string; home: boolean };
/** Một lần hai đội gặp nhau. `home`: vị trí của đội chủ nhà trong `sides`; `score`: bàn của chủ nhà rồi đội khách. */
export type Meeting = { at: string; home: 0 | 1; score: [number, number] };
type Rated = { rating: number; sd: number };
export type Forecast = Shares & { scoreline: { home: number; away: number; p: number }[]; expected_goals?: { home: number; away: number }; ratings?: { home: Rated; away: Rated }; /** Từ bảng tỉ số của bản đã khoá, như khối "Các kịch bản của trận". */ scenarios?: { both_score: number; goalless: number } };
/** Khả năng một đội đạt một suất tuỳ kết quả trận, viết đúng như bảng "Trận này đáng giá bao nhiêu" trên trang trận ("23%", "<1%"). */
export type StakeCells = { side: 0 | 1; kind: "title" | "top4" | "relegation"; win: string | null; draw: string | null; lose: string | null };
/** Một trận cùng vòng đã khoá dự đoán, theo thứ tự lúc khoá. `top`: các cách làm tròn xác suất cao nhất; `gap`: chênh lệch Radar Index. */
export type Peer = { mine: boolean; kickoff_at: string; top: string[]; gap: number | null };
/** Phần chỉ có ở trận của giải, lấy từ các bảng chỉ-thêm nên dựng lại được ở mọi thời điểm. */
export type Extras = {
  /** Các lần mô phỏng được nhận, mới nhất trước: lần cuối trước mốc và các lần trong ngày trước đó. */ stakes?: { iterations: number; cells: StakeCells[] }[];
  /** Thành tích của Radar AI ở mức nghiêng của trận này, tại mốc và vài thời điểm ngay trước đó. */ track?: { hit: number; count: number }[];
  peers?: Peer[];
};
/** Các con số của trang tại một thời điểm. `sides`: chủ nhà rồi đội khách, hoặc một đội. Trận cúp không có bảng xếp hạng: `table` là false. */
export type SiteNumbers = { kickoff_at: string | null; sides: SideNumbers[]; table: boolean; forecast: Forecast | null; /** Các lần gặp nhau mà trang có (mùa này và các mùa trước, chỉ ở giải), mới nhất trước. */ meetings?: Meeting[] } & Extras;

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
/** Dãy số người viết xếp theo thứ tự riêng: mỗi số nhận một dòng khớp còn trống; số không khớp nhận dòng còn lại để báo số đúng. */
function inAnyOrder(given: string[], rows: string[][]): string[][] {
  const left = [...rows], out = given.map((g) => { const k = left.findIndex((r) => r.includes(g)); return k === -1 ? null : left.splice(k, 1)[0]!; });
  return [...out.map((r) => r ?? left.shift() ?? []), ...left];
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

  // Kết quả trận làm đổi khả năng vô địch, vào top 4, xuống hạng ra sao.
  if (one && n.stakes?.length) {
    const kind = /vô địch|title/.test(label) ? "title" : /top[- ]?(?:4|four)(?!\p{L})/u.test(label) ? "top4" : /xuống hạng|relegat/.test(label) ? "relegation" : null, cut = label.search(/(?<!\p{L})(?:nếu|if|with)(?!\p{L})/u);
    if (kind && cut >= 0) {
      const branches = [...label.slice(cut).matchAll(/(?<!\p{L})(?:(?<w>thắng|wins?|victory)|(?<d>hoà|hòa|draws?)|(?<l>thua|lose|loss|defeat))(?!\p{L})/gu)].map((m) => (m.groups!.w ? "win" : m.groups!.d ? "draw" : "lose") as "win" | "draw" | "lose");
      const options = n.stakes.flatMap((run) => {
        const line = run.cells.find((c) => c.side === order[0]!.i && c.kind === kind), cells = branches.map((b) => line?.[b] ?? null);
        const out = line && cells.length > 0 && cells.every((c) => c !== null) ? inOrder(value, cells.map((c) => [c!.replace(/\D/g, "")])) : null;
        if (!out) return [];
        const runs = value.match(/\(([\d.,]+) (?:lần mô phỏng|simulat|runs)/);
        if (runs) out.set(runs.index! + 1, whole(run.iterations, locale));
        return [out];
      });
      const right = options.find((o) => tokensOf(value).every((t) => o.get(t.at)?.includes(t.text) ?? true));
      return right ?? options[0] ?? null;
    }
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
    if (f.scenarios && /cùng ghi bàn|both (?:teams |sides )?(?:to )?scor|không có bàn thắng|goalless|no goals/.test(label)) {
      const cells = label.split(/[;,]/).map((c) => (/cùng ghi bàn|both/.test(c) ? [rounded(f.scenarios!.both_score)] : /không có bàn thắng|goalless|no goals/.test(c) ? [rounded(f.scenarios!.goalless)] : null));
      return cells.every((c) => c !== null) ? inOrder(value, cells) : null;
    }
    // Độ chuẩn của Radar AI ở mức nghiêng này. Số trận kiểm lại tăng theo ngày và theo số giải, nên không khớp thì để người đối chiếu chứ không báo lệch.
    if (n.track && /đánh giá cao nhất ở mức (?:này|đó).*xảy ra|(?:top|likeliest) outcome at this level.*happened/.test(label)) {
      const [hit, count, more] = tokensOf(value);
      return hit && count && !more && n.track.some((t) => hit.text === String(t.hit) && whole(t.count, locale).includes(count.text)) ? new Map([[hit.at, [hit.text]], [count.at, [count.text]]]) : null;
    }
    // Các trận đá cùng giờ: giờ trong nhãn phải là giờ của chính trận này và số trận phải đúng.
    const group = label.match(/đánh giá cao nhất ở (\d+|\p{L}+) trận (\d{1,2}):(\d{2})|(?:top|likeliest) outcome in the (\d+|\p{L}+) (\d{1,2}):(\d{2}) (?:matches|games|kick-offs)/u);
    if (group && n.peers && n.kickoff_at) {
      const clock = `${Number(group[2] ?? group[5])}:${group[3] ?? group[6]}`, own = [0, 7].map((h) => { const d = new Date(Date.parse(n.kickoff_at!) + h * 3_600_000); return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`; });
      const same = n.peers.filter((p) => p.kickoff_at === n.peers!.find((x) => x.mine)?.kickoff_at);
      if (!own.includes(clock) || same.length !== countOf((group[1] ?? group[4])!)) return null;
      return inOrder(value, inAnyOrder(tokensOf(value).map((t) => t.text), same.map((p) => p.top)));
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

  // Đếm số trận thắng của một đội trong K lần gặp nhau gần nhất.
  if (one && n.meetings && /số trận .* thắng|wins for|won by/.test(label)) {
    const size = sizeOf(label, MEETINGS), i = order[0]!.i;
    if (!size || n.meetings.length < size) return null;
    return inOrder(value, [[String(n.meetings.slice(0, size).filter((m) => m.score[m.home === i ? 0 : 1] > m.score[m.home === i ? 1 : 0]).length)]]);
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
  // "Chênh lệch thứ hạng; chênh lệch bàn thua": mỗi phần một phép trừ.
  if (n.sides.length === 2 && /^(chênh lệch|gap in|difference in) /.test(label)) {
    const [a, b] = n.sides as [SideNumbers, SideNumbers];
    const cells = label.split(";").map((c): string[] | null => {
      const pick = /thứ hạng|(?:league )?position|rank/.test(c) ? "rank" : /bàn thắng|goals scored/.test(c) ? "goals_for" : /bàn thua|goals conceded/.test(c) ? "goals_against" : /(?<!\p{L})điểm(?!\p{L})|points/u.test(c) ? "points" : null;
      return pick === null || a[pick] === null || b[pick] === null ? null : [String(Math.abs(a[pick] - b[pick]))];
    });
    return cells.every((c) => c !== null) ? inOrder(value, cells) : null;
  }
  if (n.sides.length === 2 && /^khoảng cách( điểm)? giữa hai đội|points gap between the (two )?(teams|sides)/.test(label)) {
    const [a, b] = n.sides as [SideNumbers, SideNumbers], gap = String(Math.abs(a.points - b.points));
    return /điểm|points/.test(label) ? inOrder(value, [[gap]]) : phrases(value, [[/(\d+) (?:điểm|points)/, gap]]);
  }
  return null;
}

const MEETINGS = /(\d+|\p{L}+) lần(?: gặp nhau| đối đầu)? gần (?:đây|nhất)|(?:last|past|previous) (\d+|\p{L}+) (?:meetings|visits|games|matches)/u;
const sizeOf = (label: string, re: RegExp) => { const m = label.match(re); return m ? countOf((m[1] ?? m[2])!) : null; };
/** "Lần gặp nhau gần nhất" là đúng một lần, lần cuối; không phải một lần bất kỳ. */
const LAST_MEETING = /^lần(?: gặp nhau| đối đầu)? gần (?:đây )?nhất|(?:most recent|last|latest|previous) meeting(?!s)/;
const HOSTS = /(?<!\p{L})tiếp(?!\p{L})|at home to|hosting|hosted/u;

type Verb = "W" | "D" | "L";
const SAY: Record<Verb, string> = { W: "thắng", D: "hoà", L: "thua" };
const outcome = (g: { f: number; a: number }): Verb => (g.f > g.a ? "W" : g.f < g.a ? "L" : "D");
type Free = { problems: string[]; covered: Set<number> };
const SCAN = new RegExp([
  "(?<agg>tổng tỉ số|tổng tỷ số|aggregate(?: score)?(?: of)?)\\s*(?<ax>\\d+)\\s*[–-]\\s*(?<ay>\\d+)",
  "(?<nk>\\d+|\\p{L}+) (?:trận|games|matches) (?:không thắng|chưa thắng|without a win|winless)",
  "(?<nr>\\d+|\\p{L}+) (?:trận|games|matches) (?:gần nhất|vừa qua)|(?:last|past) (?<nr2>\\d+|\\p{L}+) (?:games|matches)", "(?<rest>trước đó|before that|prior to that)",
  "(?<now>không thắng|chưa thắng|winless|without a win)", "(?<nol>bất bại|unbeaten)",
  "(?<w>(?<!bàn )thắng|\\bwon\\b|\\bwins?\\b|\\bbeat\\b)", "(?<d>hoà|hòa|\\bdrew\\b|\\bdraws?\\b|\\bdrawn\\b)", "(?<l>(?<!bàn )thua|\\blost\\b|\\bloss(?:es)?\\b|\\bdefeats?\\b)",
  "(?<any>\\((?:có (?:một )?trận|gồm|one of them|including))", "(?<sx>\\d+)\\s*[–-]\\s*(?<sy>\\d+)", "\\((?<dd>\\d{1,2})\\/(?<dm>\\d{1,2})\\)", "tháng (?<mm>\\d{1,2})\\/(?<my>\\d{4})",
].join("|"), "dgu");

/**
 * Kiểm một câu kể tự do về các trận đã đá ("thắng 4–0 và 2–0, hoà 2", "Everton 1–3 Sunderland (17/5)"): mỗi tỉ số phải có trong `games`,
 * mỗi số đếm phải đúng. `games(i)`: cùng các trận, theo góc nhìn của đội thứ i. Chỉ báo điều chắc chắn sai; chữ không hiểu thì bỏ qua.
 */
function claims(text: string, from: number, o: { sides: SideNumbers[]; subject: number | null; verb: Verb | null; games: (side: number) => Game[]; scope: string }): Free {
  const low = plain(text), problems: string[] = [], covered = new Set<number>(), used = new Set<number>();
  const named = o.sides.flatMap((side, i) => side.names.flatMap((n) => [...low.matchAll(new RegExp(`(?<![\\p{L}\\d])${escape(plain(n))}(?![\\p{L}\\d])`, "gu"))].map((m) => ({ at: m.index, end: m.index + m[0].length, i })))).sort((a, b) => a.at - b.at);
  let subject = o.subject, verb = o.verb, last: Game | null = null, loose = false, namedEnd = -1, next = 0, scoreEnd = -1;
  // "hai trận gần nhất thua 0–2 và 0–3; trước đó ba trận không thắng": thu hẹp về K trận mới nhất, rồi phần còn lại.
  let lo = 0, hi = Infinity;
  const pool = () => o.games(subject ?? 0).slice(lo, hi);
  const count = (v: Verb) => pool().filter((g) => outcome(g) === v).length;
  const cover = (...at: (number | undefined)[]) => { for (const x of at) if (x !== undefined) covered.add(from + x); };
  const day = (g: Game, test: (d: Date) => boolean) => [0, 7].some((h) => test(new Date(Date.parse(g.at) + h * 3_600_000)));
  for (const m of low.matchAll(SCAN)) {
    // Tên đứng ngay sau tỉ số ("Everton 1–3 Sunderland") là đối thủ, không phải chủ ngữ mới.
    for (; next < named.length && named[next]!.at < m.index; next++) if (scoreEnd < 0 || low.slice(scoreEnd, named[next]!.at).trim() !== "") { subject = named[next]!.i; verb = null; namedEnd = named[next]!.end; }
    const g = m.groups!, at = (name: string) => m.indices!.groups![name]?.[0];
    if (g.agg) {
      const f = pool().reduce((t, x) => t + x.f, 0), a = pool().reduce((t, x) => t + x.a, 0);
      if (Number(g.ax) !== f || Number(g.ay) !== a) problems.push(`tổng tỉ số ${g.ax}–${g.ay}, trang là ${f}–${a}`);
      cover(at("ax"), at("ay"));
    } else if (g.nr || g.nr2) {
      const k = countOf((g.nr ?? g.nr2)!);
      if (k !== null && k < o.games(subject ?? 0).length) { lo = 0; hi = k; }
    } else if (g.rest) { if (hi !== Infinity) { lo = hi; hi = Infinity; } }
    else if (g.nk) {
      const k = countOf(g.nk), real = pool().length - count("W");
      if (k !== null) { if (k !== real) problems.push(`${k} trận không thắng, trang là ${real}`); if (/\d/.test(g.nk)) cover(at("nk")); }
    } else if (g.now) { if (count("W") > 0) problems.push(`ghi là không thắng, trang có ${count("W")} trận thắng`); }
    else if (g.nol) { if (count("L") > 0) problems.push(`ghi là bất bại, trang có ${count("L")} trận thua`); }
    else if (g.w || g.d || g.l) {
      verb = g.w ? "W" : g.d ? "D" : "L";
      // "thắng 3", "thua cả 4": số đếm. "thắng 4–0" là tỉ số, để nhánh dưới xử lý.
      const after = low.slice(m.index + m[0].length).match(/^\s+(?:cả\s+|all\s+)?(\d+(?![\d]|\s*[–-]\s*\d)|\p{L}+)/u), k = after ? countOf(after[1]!) : null;
      if (k !== null && (subject !== null || verb === "D")) {
        if (k !== count(verb)) problems.push(`${SAY[verb]} ${k}, trang là ${count(verb)}`);
        if (/\d/.test(after![1]!)) cover(m.index + m[0].length + after![0].length - after![1]!.length);
      }
    } else if (g.any) loose = true;
    else if (g.sx) {
      const x = Number(g.sx), y = Number(g.sy), list = pool();
      // "Everton 1–3 Sunderland": tỉ số đứng ngay sau tên đội thì bàn của đội đó viết trước.
      const exact = subject !== null && namedEnd >= 0 && low.slice(namedEnd, m.index).trim() === "";
      const fits = (t: Game) => (exact ? t.f === x && t.a === y : ((t.f === x && t.a === y) || (t.f === y && t.a === x)) && (verb === null || (subject === null && verb !== "D") || outcome(t) === verb));
      let hit = list.findIndex((t, i) => !used.has(lo + i) && fits(t));
      // "thắng 4, hoà 1 (có trận 6–0)": trận trong ngoặc là một trận bất kỳ của cả dãy, viết bàn của đội này trước.
      if (hit === -1 && loose && subject !== null) hit = list.findIndex((t, i) => !used.has(lo + i) && t.f === x && t.a === y);
      if (hit === -1) problems.push(`không thấy trận ${!exact && verb ? `${SAY[verb]} ` : ""}${x}–${y} trong ${o.scope}`);
      else { used.add(lo + hit); last = list[hit]!; }
      cover(at("sx"), at("sy")); scoreEnd = m.index + m[0].length;
    } else if (g.dd && last) {
      const hit = last;
      if (!day(hit, (d) => d.getUTCDate() === Number(g.dd) && d.getUTCMonth() + 1 === Number(g.dm))) problems.push(`ngày ${g.dd}/${g.dm} không khớp ngày đá trên trang (${new Date(Date.parse(hit.at) + 7 * 3_600_000).toISOString().slice(0, 10)})`);
      cover(at("dd"), at("dm"));
    } else if (g.mm && last) {
      const hit = last;
      if (!day(hit, (d) => d.getUTCMonth() + 1 === Number(g.mm) && d.getUTCFullYear() === Number(g.my))) problems.push(`tháng ${g.mm}/${g.my} không khớp ngày đá trên trang (${hit.at.slice(0, 10)})`);
      cover(at("mm"), at("my"));
    }
  }
  return { problems, covered };
}

/** Các nhãn mà giá trị là một câu kể: đối đầu, phong độ. null khi nhãn không thuộc loại này hoặc trang không đủ trận để kết luận. */
function free(fact: Fact, n: SiteNumbers): Free | null {
  const label = plain(fact.label), order = n.sides.map((side, i) => ({ side, i, at: placeOf(label, side) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  if (n.sides.length === 2 && n.meetings && (/gặp nhau|đối đầu|head-to-head|meetings?(?!\p{L})/u.test(label) || HOSTS.test(label)) && !/số trận .* thắng|wins for|won by/.test(label)) {
    const size = LAST_MEETING.test(label) ? 1 : sizeOf(label, MEETINGS), host = HOSTS.test(label) && order[0] ? order[0].i : null;
    let list = host === null ? n.meetings : n.meetings.filter((m) => m.home === host);
    if (size) { if (list.length < size) return null; list = list.slice(0, size); }
    if (list.length === 0) return null;
    return claims(fact.value, 0, { sides: n.sides, subject: host ?? order[0]?.i ?? null, verb: null, scope: "các lần gặp nhau mà trang có",
      games: (s) => list.map((m) => ({ f: m.score[m.home === s ? 0 : 1], a: m.score[m.home === s ? 1 : 0], at: m.at, home: m.home === s })) });
  }
  // "236, lớn nhất trong năm trận đã khoá của vòng": so với năm trận được khoá trước tiên của vòng, vì số trận đã khoá tăng dần sau lúc viết.
  const most = /radar index/.test(label) && /chênh lệch|gap|difference/.test(label) ? plain(fact.value).match(/^\s*\d+, (?:(lớn|nhỏ) nhất trong (\d+|\p{L}+) trận đã khoá của vòng|the (largest|smallest) of the (\d+|\p{L}+) matches locked (?:this|in the) round)\s*$/u) : null;
  if (most && n.peers) {
    const k = countOf((most[2] ?? most[4])!), first = k === null ? [] : n.peers.slice(0, k), mine = first.find((p) => p.mine)?.gap ?? null, gaps = first.map((p) => p.gap);
    if (k === null || first.length < k || mine === null || gaps.some((g) => g === null)) return null;
    const big = most[1] === "lớn" || most[3] === "largest", edge = big ? Math.max(...(gaps as number[])) : Math.min(...(gaps as number[]));
    const digits = tokensOf(fact.value).slice(1).map((t) => t.at);
    return { problems: mine === edge ? [] : [`ghi là ${big ? "lớn" : "nhỏ"} nhất trong ${k} trận, trang có trận chênh ${edge}`], covered: new Set(digits) };
  }
  const one = order.length === 1 ? order[0]! : null;
  if (!one?.side.games || !n.table) return null;
  const all = one.side.games, run = (text: string, from: number, games: Game[], verb: Verb | null, scope: string) => claims(text, from, { sides: [], subject: 0, verb, games: () => games, scope });
  if (/^trận gần nhất của|^last match of|['’]s? last (?:match|game)/.test(label)) {
    const tail = label.slice(label.indexOf(":") + 1), verb = !label.includes(":") ? null : /thắng|win|won|beat/.test(tail) ? "W" : /hoà|hòa|draw|drew/.test(tail) ? "D" : /thua|lost|loss|defeat/.test(tail) ? "L" : null;
    return all.length ? run(fact.value, 0, all.slice(0, 1), verb, "trận gần nhất") : null;
  }
  const size = sizeOf(label, RECENT);
  if (WDL.test(label)) {
    // Dãy thắng, hoà, thua đã có luật riêng; ở đây chỉ kiểm phần chú thích trong ngoặc.
    const note = fact.value.match(/\(([^)]*\d\s*[–-]\s*\d[^)]*)\)/), home = /sân nhà|at home/.test(label), away = /sân khách|away/.test(label);
    const games = (home || away) && !size ? all.filter((g) => g.home === home) : !home && !away && size && all.length >= size ? all.slice(0, size) : null;
    return note && games ? run(note[1]!, note.index! + 1, games, null, "các trận này") : null;
  }
  if (!size || all.length < size || /^(số trận thắng|wins) (trong|in)/.test(label)) return null;
  return run(fact.value, 0, all.slice(0, size), null, `${size} trận gần nhất`);
}

/** Chữ đi kèm số mà bộ đọc hiểu trọn; còn chữ nào ngoài đây thì chỉ kết luận phần số. */
const KNOWN = /lần mô phỏng|trong|kiểm lại|của mùa này|bậc|(?<!\p{L})(?:across|in|simulated|simulations|runs|back-checked|this season|places)(?!\p{L})|thứ|hạng|điểm|sau|trận|bàn thắng|bàn thua|ngày|points|after|from|games|matches|goals scored|goals conceded|bàn|goals|(?<=\d)(?:st|nd|rd|th)\b/giu;

/** null: không hiểu nhãn. `off`: câu kể có điều sai mà máy không tự sửa được. `part`: số đã khớp nhưng dòng còn chữ hoặc số khác mà máy không kiểm được. */
export function readFact(fact: Fact, numbers: SiteNumbers, locale: Locale): FactState | null {
  const read = expect(fact, numbers, locale), told = free(fact, numbers);
  const want = read ?? new Map<number, string[]>();
  if (want.size === 0 && !told?.problems.length && !told?.covered.size) return null;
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
  if (told?.problems.length) return { state: "off", why: told.problems.join("; ") };
  if (told) return { state: all.every((t) => want.has(t.at) || told.covered.has(t.at)) ? "match" : "part" };
  const rest = fact.value.replace(/\d+(?:[.,]\d+)*/g, (s) => "0".repeat(s.length)).replace(KNOWN, "");
  return { state: all.every((t) => want.has(t.at)) && !/\p{L}/u.test(rest) ? "match" : "part" };
}
