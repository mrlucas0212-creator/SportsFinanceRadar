import type { Locale } from "./i18n.ts";
import { stakePercent } from "./stakes-view.ts";
import type { Mover, RankRow } from "./summary-view.ts";

/**
 * Hồ sơ nhanh của một đội, viết bằng khuôn câu từ số đã có trên trang: không AI, không ý kiến.
 * Thiếu dữ kiện nào thì bỏ câu đó. Mỗi ngôn ngữ có khuôn riêng.
 */
export type Fixture = { opponent_id: number; at_home: boolean; rating: number };
export type Schedule = { team_id: number; fixtures: Fixture[]; mean: number; rank: number; of: number };

/**
 * Độ khó lịch: Radar Index trung bình của đối thủ trong `count` trận sắp tới. Hạng 1 = lịch khó nhất.
 * Không cộng lợi thế sân nhà: đây là sức mạnh đối thủ, không phải dự đoán. Đội còn ít hơn `count` trận thì tính trên số trận còn lại.
 */
export function schedules(matches: { home_team_id: number; away_team_id: number; kickoff_at: string; status: string }[], ratings: Map<number, number>, count = 5): Schedule[] {
  const open = matches.filter((m) => m.status === "scheduled").toSorted((a, b) => Date.parse(a.kickoff_at) - Date.parse(b.kickoff_at));
  const byTeam = new Map<number, Fixture[]>();
  for (const m of open) {
    for (const [team, opponent, at_home] of [[m.home_team_id, m.away_team_id, true], [m.away_team_id, m.home_team_id, false]] as const) {
      const rating = ratings.get(opponent);
      const list = byTeam.get(team) ?? [];
      if (rating === undefined || list.length >= count) continue;
      byTeam.set(team, [...list, { opponent_id: opponent, at_home, rating }]);
    }
  }
  const rows = [...byTeam].filter(([, f]) => f.length > 0).map(([team_id, fixtures]) => ({ team_id, fixtures, mean: fixtures.reduce((a, f) => a + f.rating, 0) / fixtures.length }));
  const sorted = rows.toSorted((a, b) => b.mean - a.mean || a.team_id - b.team_id);
  return sorted.map((r, k) => ({ ...r, rank: k + 1, of: sorted.length }));
}

export type TeamFacts = {
  name: string;
  teams: number;
  standing: { rank: number; points: number; played: number };
  /** Radar Index hiện tại và thay đổi so với mốc cũ. */
  index: Mover | null;
  odds: { title: number; top4: number; relegation: number } | null;
  ranks: RankRow | null;
  schedule: Schedule | null;
};

const SHOW = 0.03; // khả năng dưới mức này thì không nhắc, trừ khi không còn gì khác để nói
const THIRD = 1 / 3;

type Words = {
  label: string;
  note: string;
  standing: (f: TeamFacts) => string;
  index: (m: Mover, teams: number, since: string) => string;
  odds: (parts: string[]) => string;
  kinds: { title: string; top4: string; relegation: string };
  nothing: string;
  ranks: (r: RankRow) => string;
  schedule: (s: Schedule, level: "hard" | "middle" | "easy") => string;
};

const day = (iso: string, locale: Locale) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "UTC", day: "numeric", month: locale === "vi" ? "numeric" : "long" }).format(new Date(iso));
const whole = (x: number, locale: Locale) => Math.round(x).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB");
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

const WORDS: Record<Locale, Words> = {
  vi: {
    label: "Hồ sơ nhanh",
    note: "Đoạn này ghép tự động từ số liệu trên trang, không phải bài bình luận.",
    standing: (f) => `${f.name} đang đứng thứ ${f.standing.rank} trong ${f.teams} đội với ${f.standing.points} điểm sau ${f.standing.played} trận.`,
    index: (m, teams, since) =>
      `Radar Index của đội là ${whole(m.rating, "vi")}${m.rank ? `, xếp thứ ${m.rank} trong ${teams} đội` : ""}; ${Math.round(m.change) === 0 ? `không đổi kể từ ${since}` : `${m.change > 0 ? "tăng" : "giảm"} ${whole(Math.abs(m.change), "vi")} điểm kể từ ${since}`}.`,
    odds: (parts) => `Mô phỏng phần còn lại của mùa cho đội ${parts.join(", ")}.`,
    kinds: { title: "khả năng vô địch", top4: "khả năng vào top 4", relegation: "khả năng xuống hạng" },
    nothing: "Mô phỏng phần còn lại của mùa cho thấy đội gần như chắc chắn kết thúc ở giữa bảng: không đua vô địch, không lo xuống hạng.",
    ranks: (r) => (r.low === r.high ? `Thứ hạng cuối mùa gần như chắc chắn là ${r.low}.` : `Thứ hạng cuối mùa dễ xảy ra nhất là ${r.likely}; 8 trên 10 lần mô phỏng nằm trong khoảng ${r.low}–${r.high}.`),
    schedule: (s, level) =>
      `${s.fixtures.length} trận sắp tới gặp các đối thủ có Radar Index trung bình ${whole(s.mean, "vi")}: lịch ${{ hard: "thuộc nhóm khó nhất", middle: "ở mức trung bình", easy: "thuộc nhóm nhẹ nhất" }[level]} giải (khó thứ ${s.rank} trong ${s.of} đội).`,
  },
  en: {
    label: "At a glance",
    note: "This paragraph is assembled automatically from the figures on this page. It is not commentary.",
    standing: (f) => `${f.name} are ${ordinal(f.standing.rank)} of ${f.teams} with ${f.standing.points} points from ${f.standing.played} matches.`,
    index: (m, teams, since) =>
      `Their Radar Index is ${whole(m.rating, "en")}${m.rank ? `, ranked ${ordinal(m.rank)} of ${teams}` : ""}; ${Math.round(m.change) === 0 ? `unchanged since ${since}` : `${m.change > 0 ? "up" : "down"} ${whole(Math.abs(m.change), "en")} points since ${since}`}.`,
    odds: (parts) => `Simulating the rest of the season gives them ${parts.join(", ")}.`,
    kinds: { title: "chance of the title", top4: "chance of a top-four finish", relegation: "chance of relegation" },
    nothing: "Simulating the rest of the season, they almost certainly finish mid-table: out of the title race and clear of relegation.",
    ranks: (r) => (r.low === r.high ? `They almost certainly finish ${ordinal(r.low)}.` : `Their likeliest finish is ${ordinal(r.likely)}; 8 simulations in 10 put them between ${ordinal(r.low)} and ${ordinal(r.high)}.`),
    schedule: (s, level) =>
      `Their next ${s.fixtures.length} opponents average a Radar Index of ${whole(s.mean, "en")}: ${{ hard: "among the hardest runs", middle: "a middling run", easy: "among the easiest runs" }[level]} in the league (${ordinal(s.rank)} hardest of ${s.of}).`,
  },
};

export function teamStory(locale: Locale, f: TeamFacts): string[] {
  const w = WORDS[locale];
  const out = [w.standing(f)];
  if (f.index) out.push(w.index(f.index, f.teams, day(f.index.since, locale)));
  if (f.odds) {
    const kinds = (["title", "top4", "relegation"] as const).filter((k) => f.odds![k] >= SHOW);
    // "a X, b Y": mỗi ngôn ngữ đặt số trước hay sau theo cách nói của mình.
    const part = (k: "title" | "top4" | "relegation") => (locale === "vi" ? `${stakePercent(f.odds![k])} ${w.kinds[k]}` : `a ${stakePercent(f.odds![k])} ${w.kinds[k]}`);
    out.push(kinds.length > 0 ? w.odds(kinds.map(part)) : w.nothing);
  }
  if (f.ranks) out.push(w.ranks(f.ranks));
  if (f.schedule && f.schedule.fixtures.length >= 3) {
    const share = (f.schedule.rank - 1) / Math.max(1, f.schedule.of - 1);
    out.push(w.schedule(f.schedule, share < THIRD ? "hard" : share > 1 - THIRD ? "easy" : "middle"));
  }
  return out;
}

export const teamStoryLabels = (locale: Locale) => ({ label: WORDS[locale].label, note: WORDS[locale].note });
