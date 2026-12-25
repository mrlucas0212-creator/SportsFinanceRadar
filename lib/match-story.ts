import type { Locale } from "./i18n.ts";
import { percents, type Outcome, type Shares, type Side } from "./match-view.ts";
import { stakePercent, type StakeKind, type StakeLine } from "./stakes-view.ts";

/**
 * Đoạn tóm tắt trận viết bằng khuôn câu, chỉ điền số đã có trên trang: không AI, không ý kiến, không bịa được.
 * Thiếu dữ kiện nào thì bỏ câu đó. Mỗi ngôn ngữ có khuôn riêng.
 */
export type StoryFacts = {
  names: { home: string; away: string };
  home: Side;
  away: Side;
  /** Dự đoán đã khoá của mô hình, nếu có. */
  forecast: Shares | null;
  /** Dòng độ quan trọng lớn nhất của trận và tên đội của nó. */
  stake: { team: string; atHome: boolean; line: StakeLine } | null;
  /** Thứ hạng sức công và sức thủ của hai đội trong giải (1 = tốt nhất), tính từ các trận trước trận này. */
  matchup?: { home: { attack: number; defence: number }; away: { attack: number; defence: number }; size: number } | null;
  /** Các lần gặp nhau ở giải trong những mùa trước, tính theo hai đội của trận này. `since`: nhãn mùa sớm nhất (2023/24). */
  past?: { meetings: number; home_wins: number; draws: number; away_wins: number; since: string } | null;
  /** Tỉ số dễ xảy ra nhất trong bản dự đoán đã khoá. */
  topScore?: { home: number; away: number; p: number } | null;
  /** Kết quả, khi trận đã xong. */
  result: { outcome: Outcome; home_score: number; away_score: number } | null;
};

const CLOSE = 0.05; // hai kết quả hàng đầu cách nhau dưới mức này thì gọi là trận cân bằng
const UPSET = 0.25; // kết quả được cho dưới mức này mà xảy ra thì gọi là bất ngờ
const MIN_FORM = 3;
const MIN_PAST = 3; // dưới ba lần gặp thì không kể lịch sử trong đoạn tóm tắt
const MAX_BEFORE = 5; // đoạn trước trận dài nhất năm câu

type Words = {
  label: string;
  note: string;
  standing: (team: string, s: Side) => string;
  standings: (a: string, b: string) => string;
  form: (n: number, home: string, h: number[], away: string, a: number[]) => string;
  balanced: (names: StoryFacts["names"], p: number[]) => string;
  favourite: (fav: string, other: string, pFav: number, pDraw: number, pOther: number) => string;
  matchup: (home: string, away: string, m: NonNullable<StoryFacts["matchup"]>) => string;
  mismatch: (strong: string, weak: string, attack: number, defence: number, size: number) => string;
  past: (n: StoryFacts["names"], p: NonNullable<StoryFacts["past"]>) => string;
  topScore: (score: string, p: number) => string;
  stakeBefore: (team: string, line: StakeLine) => string;
  won: (winner: string, loser: string, score: string, atHome: boolean) => string;
  drew: (names: StoryFacts["names"], score: string) => string;
  given: (p: number, top: boolean, upset: boolean) => string;
  stakeAfter: (team: string, kind: StakeKind, p: string) => string;
};

const KIND_VI: Record<StakeKind, string> = { title: "vô địch", top4: "vào top 4", relegation: "xuống hạng" };
const KIND_EN: Record<StakeKind, string> = { title: "winning the title", top4: "a top-four finish", relegation: "relegation" };
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const WORDS: Record<Locale, Words> = {
  vi: {
    label: "Tóm tắt",
    note: "Đoạn này được ghép tự động từ các con số trên trang.",
    standing: (t, s) => `${t} đứng thứ ${s.rank} với ${s.points} điểm sau ${s.played} trận`,
    standings: (a, b) => `${a}; ${b}.`,
    form: (n, home, h, away, a) => `${n} trận gần nhất: ${home} thắng ${h[0]}, hoà ${h[1]}, thua ${h[2]}; ${away} thắng ${a[0]}, hoà ${a[1]}, thua ${a[2]}.`,
    balanced: (n, p) => `Radar AI coi đây là trận cân bằng: ${n.home} thắng ${p[0]}%, hoà ${p[1]}%, ${n.away} thắng ${p[2]}%.`,
    favourite: (fav, other, a, d, b) => `Radar AI nghiêng về ${fav} với ${a}% khả năng thắng; hoà ${d}%, ${other} thắng ${b}%.`,
    matchup: (h, a, m) => `Tính theo bàn thắng đã chỉnh theo đối thủ, hàng công của ${h} xếp thứ ${m.home.attack}/${m.size} giải và gặp hàng thủ thứ ${m.away.defence} của ${a}; chiều ngược lại, hàng công thứ ${m.away.attack} của ${a} gặp hàng thủ thứ ${m.home.defence}.`,
    mismatch: (s, wk, att, def, n) => `Chỗ lệch rõ nhất: hàng công thứ ${att}/${n} của ${s} đối mặt hàng thủ thứ ${def}/${n} của ${wk}.`,
    past: (n, p) => `Ở giải từ mùa ${p.since}, hai đội gặp nhau ${p.meetings} lần: ${n.home} thắng ${p.home_wins}, hoà ${p.draws}, ${n.away} thắng ${p.away_wins}.`,
    topScore: (score, p) => `Tỉ số Radar AI cho là dễ xảy ra nhất là ${score}, nhưng cũng chỉ ${p}%.`,
    stakeBefore: (team, l) => `Điều đáng chú ý nhất: khả năng ${team} ${KIND_VI[l.kind]} là ${stakePercent(l.win)} nếu thắng và ${stakePercent(l.lose)} nếu thua.`,
    won: (w, l, score, atHome) => `${w} thắng ${l} ${score}${atHome ? " trên sân nhà" : " trên sân khách"}.`,
    drew: (n, score) => `${n.home} và ${n.away} hoà ${score}.`,
    given: (p, top, upset) =>
      `Trước trận, Radar AI cho kết quả này ${p}%` + (top ? ", cao nhất trong ba kết quả." : upset ? ". Đây là kết quả bất ngờ so với Radar AI." : "."),
    stakeAfter: (team, kind, p) => `Theo mô phỏng trước trận, với kết quả này khả năng ${team} ${KIND_VI[kind]} là ${p}.`,
  },
  en: {
    label: "Summary",
    note: "This paragraph is assembled automatically from the figures on this page.",
    standing: (t, s) => `${t} are ${ordinal(s.rank!)} with ${plural(s.points, "point", "points")} from ${plural(s.played, "match", "matches")}`,
    standings: (a, b) => `${a}; ${b}.`,
    form: (n, home, h, away, a) => `Last ${n} matches: ${home} won ${h[0]}, drew ${h[1]}, lost ${h[2]}; ${away} won ${a[0]}, drew ${a[1]}, lost ${a[2]}.`,
    balanced: (n, p) => `Radar AI sees an even match: ${n.home} win ${p[0]}%, draw ${p[1]}%, ${n.away} win ${p[2]}%.`,
    favourite: (fav, other, a, d, b) => `Radar AI leans towards ${fav} at ${a}% to win; draw ${d}%, ${other} win ${b}%.`,
    matchup: (h, a, m) => `On goals adjusted for opponents, ${h}'s attack ranks ${ordinal(m.home.attack)} of ${m.size} in the league and meets ${a}'s ${ordinal(m.away.defence)}-ranked defence; the other way, ${a}'s ${ordinal(m.away.attack)}-ranked attack meets the ${ordinal(m.home.defence)}-ranked defence.`,
    mismatch: (s, wk, att, def, n) => `The clearest mismatch: ${s}'s attack, ${ordinal(att)} of ${n}, against ${wk}'s defence, ${ordinal(def)} of ${n}.`,
    past: (n, p) => `In the league since ${p.since} the sides have met ${p.meetings} times: ${n.home} won ${p.home_wins}, ${p.draws} drawn, ${n.away} won ${p.away_wins}.`,
    topScore: (score, p) => `The single most likely score in Radar AI is ${score}, and even that is only ${p}%.`,
    stakeBefore: (team, l) => `What matters most: ${team}'s chance of ${KIND_EN[l.kind]} is ${stakePercent(l.win)} with a win and ${stakePercent(l.lose)} with a defeat.`,
    won: (w, l, score, atHome) => `${w} beat ${l} ${score} ${atHome ? "at home" : "away"}.`,
    drew: (n, score) => `${n.home} and ${n.away} drew ${score}.`,
    given: (p, top, upset) =>
      `Before kick-off Radar AI gave this result ${p}%` + (top ? ", the highest of the three." : upset ? ". That makes it a surprise by Radar AI's reckoning." : "."),
    stakeAfter: (team, kind, p) => `In the pre-match simulation, this result put ${team}'s chance of ${KIND_EN[kind]} at ${p}.`,
  },
};

export const storyLabels = (locale: Locale) => ({ label: WORDS[locale].label, note: WORDS[locale].note });

const tally = (s: Side, n: number) => {
  const recent = s.form.slice(-n);
  return [recent.filter((r) => r === "win").length, recent.filter((r) => r === "draw").length, recent.filter((r) => r === "loss").length];
};

export type Part = { kind: "standing" | "forecast" | "stake" | "matchup" | "past" | "form" | "score"; text: string };
/** Thứ tự quan trọng khi phải bỏ bớt câu. */
const RANK: Record<Part["kind"], number> = { standing: 1, forecast: 2, stake: 3, matchup: 4, past: 5, form: 6, score: 7 };

/** Các câu của đoạn tóm tắt. Trận chưa đá: vị trí, phong độ, mô hình, điều đáng chú ý. Trận đã xong: kết quả, mô hình đã nói gì, hệ quả. */
export function matchStory(locale: Locale, f: StoryFacts): string[] {
  const w = WORDS[locale];
  const out: string[] = [];
  const shares = f.forecast ? percents([f.forecast.p_home, f.forecast.p_draw, f.forecast.p_away]) : null;

  if (f.result) {
    const { outcome, home_score, away_score } = f.result;
    const score = `${home_score}–${away_score}`;
    out.push(outcome === "draw" ? w.drew(f.names, score) : outcome === "home" ? w.won(f.names.home, f.names.away, score, true) : w.won(f.names.away, f.names.home, `${away_score}–${home_score}`, false));
    if (f.forecast && shares) {
      const raw = [f.forecast.p_home, f.forecast.p_draw, f.forecast.p_away];
      const i = outcome === "home" ? 0 : outcome === "draw" ? 1 : 2;
      const top = raw.every((x, k) => k === i || raw[i]! > x);
      out.push(w.given(shares[i]!, top, !top && raw[i]! < UPSET));
    }
    if (f.stake) {
      const won = (outcome === "home") === f.stake.atHome;
      const p = outcome === "draw" ? f.stake.line.draw : won ? f.stake.line.win : f.stake.line.lose;
      if (p !== null) out.push(w.stakeAfter(f.stake.team, f.stake.line.kind, stakePercent(p)));
    }
    return out;
  }

  // Quá năm câu thì bỏ câu kém quan trọng nhất, thứ tự đọc giữ nguyên.
  const parts = storyParts(locale, f);
  const keep = new Set([...parts].sort((a, b) => RANK[a.kind] - RANK[b.kind]).slice(0, MAX_BEFORE));
  return parts.filter((p) => keep.has(p)).map((p) => p.text);
}

/** Mọi câu nói được về một trận chưa đá, kèm loại câu. Đoạn tóm tắt lấy vài câu; phần nhận định trước trận lấy cả. */
export function storyParts(locale: Locale, f: StoryFacts): Part[] {
  const w = WORDS[locale];
  const shares = f.forecast ? percents([f.forecast.p_home, f.forecast.p_draw, f.forecast.p_away]) : null;
  const parts: Part[] = [];
  if (f.home.rank !== null && f.away.rank !== null) parts.push({ kind: "standing", text: w.standings(w.standing(f.names.home, f.home), w.standing(f.names.away, f.away)) });
  const n = Math.min(f.home.form.length, f.away.form.length, 5);
  if (n >= MIN_FORM) parts.push({ kind: "form", text: w.form(n, f.names.home, tally(f.home, n), f.names.away, tally(f.away, n)) });
  if (f.forecast && shares) {
    const { p_home, p_draw, p_away } = f.forecast;
    const best = Math.max(p_home, p_away);
    const second = [p_home, p_draw, p_away].sort((a, b) => b - a)[1]!;
    if (p_draw >= best || best - second < CLOSE) parts.push({ kind: "forecast", text: w.balanced(f.names, shares) });
    else if (p_home > p_away) parts.push({ kind: "forecast", text: w.favourite(f.names.home, f.names.away, shares[0]!, shares[1]!, shares[2]!) });
    else parts.push({ kind: "forecast", text: w.favourite(f.names.away, f.names.home, shares[2]!, shares[1]!, shares[0]!) });
  }
  if (f.matchup) {
    const m = f.matchup;
    // Lệch rõ: hàng công thuộc phần tư tốt nhất gặp hàng thủ thuộc phần tư kém nhất. Có chỗ lệch thì chỉ nói chỗ lệch, không kể cả bốn thứ hạng.
    const top = Math.ceil(m.size / 4), bottom = m.size - top + 1;
    const gaps = [
      { strong: f.names.home, weak: f.names.away, attack: m.home.attack, defence: m.away.defence },
      { strong: f.names.away, weak: f.names.home, attack: m.away.attack, defence: m.home.defence },
    ].filter((g) => g.attack <= top && g.defence >= bottom).sort((a, b) => b.defence - b.attack - (a.defence - a.attack));
    parts.push({ kind: "matchup", text: gaps[0] ? w.mismatch(gaps[0].strong, gaps[0].weak, gaps[0].attack, gaps[0].defence, m.size) : w.matchup(f.names.home, f.names.away, m) });
  }
  if (f.past && f.past.meetings >= MIN_PAST) parts.push({ kind: "past", text: w.past(f.names, f.past) });
  if (f.forecast && f.topScore) parts.push({ kind: "score", text: w.topScore(`${f.topScore.home}–${f.topScore.away}`, Math.round(f.topScore.p * 100)) });
  if (f.stake) parts.push({ kind: "stake", text: w.stakeBefore(f.stake.team, f.stake.line) });
  return parts;
}
