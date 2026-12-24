import type { Tiebreaker } from "../packages/engine/rules/league.ts";
import { standings, type Match, type Team } from "./football-view.ts";
import type { Locale } from "./i18n.ts";
import { rankHistory, strengthPoints } from "./table-view.ts";

/**
 * Đoạn tóm tắt giải viết bằng khuôn câu, chỉ điền số Sports Finance Radar tự tính và đã có trên trang: không AI, không ý kiến.
 * Thiếu dữ kiện nào thì bỏ câu đó. Mỗi ngôn ngữ có khuôn riêng.
 */
type Named = { name: string };
export type LeagueFacts = {
  leader: Named & { points: number; played: number };
  second: (Named & { points: number }) | null;
  /** Đội có xác suất vô địch cao nhất theo mô phỏng cả mùa. */
  favourite: (Named & { p: number; is_leader: boolean }) | null;
  /** Đội đứng cao nhất trong nhóm xuống hạng và đội đứng ngay trên nhóm đó. */
  drop: { rank: number; team: Named & { points: number }; safe: Named & { points: number } } | null;
  hot: (Named & { points: number }) | null;
  cold: (Named & { points: number }) | null;
  climber: (Named & { from: number; to: number }) | null;
  faller: (Named & { from: number; to: number }) | null;
  attack: string | null;
  defence: string | null;
  scorer: (Named & { team: string; goals: number }) | null;
};

const SPAN = 5;
const MAX_SENTENCES = 6;
const MOVE = 3; // lên hoặc tụt từ ngần này bậc trong 5 trận mới đáng nêu

/** Rút dữ kiện từ bảng, lịch sử hạng, sức công–thủ, mô phỏng và danh sách ghi bàn. Chưa đá trận nào thì null. */
export function leagueFacts(input: {
  teams: Team[]; matches: Match[]; tiebreakers: Tiebreaker[] | null; zones: { key: string; from: number; to: number }[];
  title: { team_id: number; p: number }[]; scorer: { name: string; team_id: number; goals: number } | null;
}): LeagueFacts | null {
  const { teams, matches, tiebreakers } = input;
  const table = standings(teams, matches, tiebreakers);
  const name = (id: number) => teams.find((t) => t.id === id)?.short_name ?? "";
  const first = table[0];
  if (!first || first.played === 0) return null;
  const second = table[1] ?? null;
  const best = [...input.title].sort((a, b) => b.p - a.p)[0];
  const down = input.zones.find((z) => z.key === "relegation");
  const [edge, safe] = down ? [table.find((r) => r.rank >= down.from), [...table].reverse().find((r) => r.rank < down.from)] : [];
  const points5 = (form: string[]) => form.slice(-SPAN).reduce((sum, r) => sum + (r === "win" ? 3 : r === "draw" ? 1 : 0), 0);
  const formed = table.filter((r) => r.form.length >= SPAN).map((r) => ({ name: name(r.team_id), points: points5(r.form) }));
  const hot = formed.reduce<(typeof formed)[number] | null>((a, b) => (a && a.points >= b.points ? a : b), null);
  const cold = formed.reduce<(typeof formed)[number] | null>((a, b) => (a && a.points < b.points ? a : b), null);
  const moves = teams.flatMap((t) => {
    const ranks = rankHistory(teams, matches, tiebreakers, t.id).map((s) => s.rank);
    return ranks.length > SPAN ? [{ name: t.short_name, from: ranks.at(-1 - SPAN)!, to: ranks.at(-1)! }] : [];
  });
  const climber = [...moves].sort((a, b) => b.from - b.to - (a.from - a.to))[0];
  const faller = [...moves].sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  const fit = strengthPoints(teams, matches)?.points;
  return {
    leader: { name: name(first.team_id), points: first.points, played: first.played },
    second: second && { name: name(second.team_id), points: second.points },
    favourite: best && best.p > 0 ? { name: name(best.team_id), p: best.p, is_leader: best.team_id === first.team_id } : null,
    drop: edge && safe ? { rank: edge.rank, team: { name: name(edge.team_id), points: edge.points }, safe: { name: name(safe.team_id), points: safe.points } } : null,
    hot: hot && cold && hot.points > cold.points ? hot : null,
    cold: hot && cold && hot.points > cold.points ? cold : null,
    climber: climber && climber.from - climber.to >= MOVE ? climber : null,
    faller: faller && faller.to - faller.from >= MOVE ? faller : null,
    attack: fit?.find((p) => p.attack_rank === 1)?.short_name ?? null,
    defence: fit?.find((p) => p.defence_rank === 1)?.short_name ?? null,
    scorer: input.scorer && input.scorer.goals > 0 ? { name: input.scorer.name, team: name(input.scorer.team_id), goals: input.scorer.goals } : null,
  };
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const percent = (p: number) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : `${Math.round(p * 100)}%`);

type Words = {
  label: string;
  note: string;
  leader: (f: LeagueFacts) => string;
  favourite: (name: string, p: string, isLeader: boolean) => string;
  drop: (d: NonNullable<LeagueFacts["drop"]>) => string;
  form: (hot: NonNullable<LeagueFacts["hot"]>, cold: NonNullable<LeagueFacts["cold"]>) => string;
  climber: (m: NonNullable<LeagueFacts["climber"]>) => string;
  faller: (m: NonNullable<LeagueFacts["faller"]>) => string;
  strength: (attack: string, defence: string) => string;
  scorer: (s: NonNullable<LeagueFacts["scorer"]>) => string;
};

const WORDS: Record<Locale, Words> = {
  vi: {
    label: "Tóm tắt",
    note: "Đoạn này được ghép tự động từ các con số trên trang.",
    leader: ({ leader: a, second: b }) =>
      `${a.name} dẫn đầu với ${a.points} điểm sau ${a.played} trận` + (!b ? "." : a.points === b.points ? `, bằng điểm với ${b.name} và xếp trên nhờ chỉ số phụ.` : `, hơn ${b.name} ${a.points - b.points} điểm.`),
    favourite: (n, p, isLeader) => (isLeader ? `Mô phỏng cả mùa cho đội này ${p} khả năng vô địch.` : `Mô phỏng cả mùa lại nghiêng về ${n}, với ${p} khả năng vô địch.`),
    drop: (d) =>
      `Ở cuối bảng, ${d.team.name} đứng thứ ${d.rank} với ${d.team.points} điểm, ` + (d.safe.points === d.team.points ? `bằng điểm với ${d.safe.name} ở vị trí an toàn.` : `kém vị trí an toàn của ${d.safe.name} ${d.safe.points - d.team.points} điểm.`),
    form: (h, c) => `Trong ${SPAN} trận gần nhất, ${h.name} lấy nhiều điểm nhất (${h.points}), ${c.name} ít nhất (${c.points}).`,
    climber: (m) => `${m.name} lên nhiều nhất trong ${SPAN} trận qua, từ hạng ${m.from} lên hạng ${m.to}.`,
    faller: (m) => `${m.name} tụt sâu nhất, từ hạng ${m.from} xuống hạng ${m.to}.`,
    strength: (a, d) => (a === d ? `Tính theo bàn thắng đã chỉnh theo đối thủ, ${a} có cả hàng công mạnh nhất và hàng thủ chắc nhất.` : `Tính theo bàn thắng đã chỉnh theo đối thủ, hàng công mạnh nhất là ${a}, hàng thủ chắc nhất là ${d}.`),
    scorer: (s) => `${s.name} (${s.team}) dẫn đầu danh sách ghi bàn với ${s.goals} bàn.`,
  },
  en: {
    label: "Summary",
    note: "This paragraph is assembled automatically from the figures on this page.",
    leader: ({ leader: a, second: b }) =>
      `${a.name} lead with ${plural(a.points, "point", "points")} from ${plural(a.played, "match", "matches")}` +
      (!b ? "." : a.points === b.points ? `, level on points with ${b.name} and ahead on tiebreakers.` : `, ${plural(a.points - b.points, "point", "points")} clear of ${b.name}.`),
    favourite: (n, p, isLeader) => (isLeader ? `The season simulation puts their title chance at ${p}.` : `The season simulation nevertheless favours ${n}, at ${p} for the title.`),
    drop: (d) =>
      `At the bottom, ${d.team.name} are ${ordinal(d.rank)} with ${plural(d.team.points, "point", "points")}, ` +
      (d.safe.points === d.team.points ? `level with ${d.safe.name} in the last safe place.` : `${plural(d.safe.points - d.team.points, "point", "points")} behind ${d.safe.name} in the last safe place.`),
    form: (h, c) => `Over the last ${SPAN} matches ${h.name} have taken the most points (${h.points}) and ${c.name} the fewest (${c.points}).`,
    climber: (m) => `${m.name} have climbed furthest in the last ${SPAN} matches, from ${ordinal(m.from)} to ${ordinal(m.to)}.`,
    faller: (m) => `${m.name} have dropped furthest, from ${ordinal(m.from)} to ${ordinal(m.to)}.`,
    strength: (a, d) => (a === d ? `On goals adjusted for opponents, ${a} have both the best attack and the best defence.` : `On goals adjusted for opponents, the best attack belongs to ${a} and the best defence to ${d}.`),
    scorer: (s) => `${s.name} (${s.team}) leads the scoring chart with ${plural(s.goals, "goal", "goals")}.`,
  },
};

export const leagueStoryLabels = (locale: Locale) => ({ label: WORDS[locale].label, note: WORDS[locale].note });

/** Các câu của đoạn tóm tắt giải: đầu bảng, mô phỏng, cuối bảng, phong độ, đội lên xuống, công–thủ, chân sút. */
export function leagueStory(locale: Locale, f: LeagueFacts): string[] {
  const w = WORDS[locale];
  const out = [w.leader(f)];
  if (f.favourite) out.push(w.favourite(f.favourite.name, percent(f.favourite.p), f.favourite.is_leader));
  if (f.drop) out.push(w.drop(f.drop));
  if (f.hot && f.cold) out.push(w.form(f.hot, f.cold));
  const tail: string[] = [];
  if (f.attack && f.defence) tail.push(w.strength(f.attack, f.defence));
  if (f.scorer) tail.push(w.scorer(f.scorer));
  // Dài nhất sáu câu: hai câu đội lên và tụt là thứ bỏ trước, câu tụt bỏ đầu tiên.
  const movers = [f.climber && w.climber(f.climber), f.faller && w.faller(f.faller)].filter((x): x is string => Boolean(x));
  const room = Math.max(0, MAX_SENTENCES - out.length - tail.length);
  return [...out, ...movers.slice(0, room), ...tail];
}
