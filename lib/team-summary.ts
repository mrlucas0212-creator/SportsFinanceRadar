import type { Locale } from "./i18n.ts";
import type { Result } from "./football-view.ts";

/**
 * Đoạn tóm tắt đội viết bằng khuôn câu, chỉ điền số Sports Finance Radar tự tính và đã có trên trang: không AI, không ý kiến.
 * Thiếu dữ kiện nào thì bỏ câu đó. Mỗi ngôn ngữ có khuôn riêng.
 */
export type TeamFacts = {
  name: string;
  size: number;
  rank: number;
  points: number;
  played: number;
  form: Result[];
  /** Hạng sau từng trận đã đá, cũ trước mới sau. */
  ranks: number[];
  strength: { attack_rank: number; defence_rank: number } | null;
  /** Hạng trong bảng chỉ tính sân nhà và bảng chỉ tính sân khách. */
  venue: { home_rank: number; away_rank: number } | null;
  scorer: { name: string; goals: number; team_goals: number } | null;
  next: { opponent: string; opponent_rank: number; at_home: boolean } | null;
};

const SPAN = 5; // so hạng hiện tại với hạng trước đó 5 trận
const LEAN = 6; // công và thủ lệch nhau từ ngần này bậc thì gọi tên điểm tựa
const VENUE_GAP = 6; // bảng sân nhà và sân khách lệch nhau từ ngần này bậc thì nêu
const MIN_FORM = 3;
const MIN_SHARE = 0.25; // chân sút chính ghi từ một phần tư số bàn của đội thì nêu tỉ trọng

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Words = {
  label: string;
  note: string;
  standing: (f: TeamFacts) => string;
  moved: (from: number, to: number, span: number) => string;
  steady: (rank: number, span: number) => string;
  form: (n: number, w: number, d: number, l: number) => string;
  strength: (attack: number, defence: number, size: number, lean: "attack" | "defence" | null) => string;
  venue: (home: number, away: number, better: "home" | "away") => string;
  scorer: (name: string, goals: number, total: number, share: number | null) => string;
  next: (opponent: string, rank: number, atHome: boolean) => string;
};

const WORDS: Record<Locale, Words> = {
  vi: {
    label: "Tóm tắt",
    note: "Đoạn này được ghép tự động từ các con số trên trang.",
    standing: (f) => `${f.name} đứng thứ ${f.rank}/${f.size} với ${f.points} điểm sau ${f.played} trận.`,
    moved: (from, to, span) => `So với ${span} trận trước, đội đã ${to < from ? "lên" : "tụt"} ${Math.abs(from - to)} bậc, từ hạng ${from} ${to < from ? "lên" : "xuống"} hạng ${to}.`,
    steady: (rank, span) => `Đội giữ nguyên hạng ${rank} so với ${span} trận trước.`,
    form: (n, w, d, l) => `${n} trận gần nhất ở giải: thắng ${w}, hoà ${d}, thua ${l}.`,
    strength: (a, d, n, lean) =>
      `Tính theo bàn thắng đã chỉnh theo đối thủ, hàng công xếp thứ ${a}/${n} và hàng thủ xếp thứ ${d}/${n}` +
      (lean === "attack" ? ": đội dựa vào hàng công nhiều hơn." : lean === "defence" ? ": đội dựa vào hàng thủ nhiều hơn." : "."),
    venue: (h, a, better) => `Đội đá ${better === "home" ? "sân nhà tốt hơn hẳn sân khách" : "sân khách tốt hơn hẳn sân nhà"}: hạng ${h} nếu chỉ tính sân nhà, hạng ${a} nếu chỉ tính sân khách.`,
    scorer: (name, g, total, share) => `${name} ghi nhiều nhất với ${g} bàn` + (share === null ? "." : `, bằng ${share}% trong ${total} bàn của đội.`),
    next: (o, r, atHome) => `Trận tới ở giải: ${atHome ? "tiếp" : "làm khách của"} ${o}, đội đang đứng thứ ${r}.`,
  },
  en: {
    label: "Summary",
    note: "This paragraph is assembled automatically from the figures on this page.",
    standing: (f) => `${f.name} are ${ordinal(f.rank)} of ${f.size} with ${plural(f.points, "point", "points")} from ${plural(f.played, "match", "matches")}.`,
    moved: (from, to, span) => `Compared with ${span} matches ago they have ${to < from ? "climbed" : "dropped"} ${plural(Math.abs(from - to), "place", "places")}, from ${ordinal(from)} to ${ordinal(to)}.`,
    steady: (_rank, span) => `That is the same position as ${span} matches ago.`,
    form: (n, w, d, l) => `Last ${n} league matches: won ${w}, drew ${d}, lost ${l}.`,
    strength: (a, d, n, lean) =>
      `On goals adjusted for opponents, the attack ranks ${ordinal(a)} of ${n} and the defence ${ordinal(d)} of ${n}` +
      (lean === "attack" ? ": the side leans more on its attack." : lean === "defence" ? ": the side leans more on its defence." : "."),
    venue: (h, a, better) => `They are far better ${better === "home" ? "at home than away" : "away than at home"}: ${ordinal(h)} on home matches alone, ${ordinal(a)} on away matches alone.`,
    scorer: (name, g, total, share) => `${name} is the top scorer with ${plural(g, "goal", "goals")}` + (share === null ? "." : `, ${share}% of the team's ${total}.`),
    next: (o, r, atHome) => `Next in the league: ${atHome ? "at home to" : "away to"} ${o}, who are ${ordinal(r)}.`,
  },
};

export const teamStoryLabels = (locale: Locale) => ({ label: WORDS[locale].label, note: WORDS[locale].note });

/** Các câu của đoạn tóm tắt đội: vị trí, xu hướng hạng, phong độ, công–thủ, sân nhà–sân khách, chân sút, trận tới. Chưa đá trận nào thì không có gì. */
export function teamStory(locale: Locale, f: TeamFacts): string[] {
  if (f.played === 0) return [];
  const w = WORDS[locale];
  const out = [w.standing(f)];
  if (f.ranks.length > SPAN) {
    const from = f.ranks.at(-1 - SPAN)!, to = f.ranks.at(-1)!;
    out.push(from === to ? w.steady(to, SPAN) : w.moved(from, to, SPAN));
  }
  const recent = f.form.slice(-5);
  if (recent.length >= MIN_FORM) out.push(w.form(recent.length, recent.filter((r) => r === "win").length, recent.filter((r) => r === "draw").length, recent.filter((r) => r === "loss").length));
  if (f.strength) {
    const gap = f.strength.defence_rank - f.strength.attack_rank;
    out.push(w.strength(f.strength.attack_rank, f.strength.defence_rank, f.size, gap >= LEAN ? "attack" : gap <= -LEAN ? "defence" : null));
  }
  if (f.venue && Math.abs(f.venue.home_rank - f.venue.away_rank) >= VENUE_GAP) out.push(w.venue(f.venue.home_rank, f.venue.away_rank, f.venue.home_rank < f.venue.away_rank ? "home" : "away"));
  if (f.scorer && f.scorer.goals > 0) {
    const share = f.scorer.team_goals > 0 && f.scorer.goals <= f.scorer.team_goals ? f.scorer.goals / f.scorer.team_goals : null;
    out.push(w.scorer(f.scorer.name, f.scorer.goals, f.scorer.team_goals, share !== null && share >= MIN_SHARE ? Math.round(share * 100) : null));
  }
  if (f.next) out.push(w.next(f.next.opponent, f.next.opponent_rank, f.next.at_home));
  return out;
}
