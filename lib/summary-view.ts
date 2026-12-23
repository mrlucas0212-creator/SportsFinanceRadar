import type { Locale } from "./i18n.ts";

/** Đọc tóm tắt mô phỏng mùa và lịch sử Lucas Index thành thứ người xem hiểu được. Hàm thuần. */
export type RankPoints = { rank: number; mean: number; p10: number; p50: number; p90: number };
export type TeamRanks = { team_id: number; ranks: number[] };
export type Slot = { label_key: string; from_rank: number; to_rank: number };
export type Threshold = { kind: "title" | "top4" | "safety"; rank: number; typical: number; low: number; high: number };

/**
 * Mốc điểm: số điểm của đội đứng ở thứ hạng chốt của từng mục tiêu. Vô địch: hạng 1. Top 4: hạng cuối của suất.
 * Trụ hạng: hạng an toàn cuối cùng, ngay trên nhóm xuống hạng. Luật giải không có suất nào thì bỏ mốc đó.
 */
/**
 * `playoffRank`: thứ hạng phải đá trận tranh suất trụ hạng với đội hạng dưới (Ligue 1: hạng 16). Vị trí đó chưa an toàn,
 * nên mốc trụ hạng lùi lên một bậc.
 */
export function thresholds(points: RankPoints[], slots: Slot[], playoffRank: number | null = null): Threshold[] {
  const at = (kind: Threshold["kind"], rank: number | undefined): Threshold[] => {
    const p = points.find((x) => x.rank === rank);
    return p ? [{ kind, rank: p.rank, typical: p.p50, low: p.p10, high: p.p90 }] : [];
  };
  const slot = (key: string) => slots.find((s) => s.label_key === key);
  const down = slot("relegation");
  return [...at("title", slot("title")?.to_rank), ...at("top4", slot("top4")?.to_rank), ...at("safety", down && (down.from_rank - 1 === playoffRank ? playoffRank - 1 : down.from_rank - 1))];
}

export type RankRow = { team_id: number; ranks: number[]; expected: number; likely: number; low: number; high: number };

/** Mỗi đội: hạng kỳ vọng, hạng dễ xảy ra nhất, và khoảng hạng chứa 80% số lần mô phỏng. Xếp theo hạng kỳ vọng. */
export function rankRows(teams: TeamRanks[]): RankRow[] {
  const quantile = (ranks: number[], q: number) => {
    let seen = 0;
    for (let k = 0; k < ranks.length; k++) {
      seen += ranks[k]!;
      if (seen >= q - 1e-9) return k + 1;
    }
    return ranks.length;
  };
  return teams
    .map(({ team_id, ranks }) => ({
      team_id, ranks,
      expected: ranks.reduce((sum, p, k) => sum + p * (k + 1), 0),
      likely: ranks.indexOf(Math.max(...ranks)) + 1,
      low: quantile(ranks, 0.1), high: quantile(ranks, 0.9),
    }))
    .sort((a, b) => a.expected - b.expected || a.team_id - b.team_id);
}

export type RatingPoint = { team_id: number; as_of: string; rating: number; rank: number | null };
export type Mover = { team_id: number; rating: number; rank: number | null; change: number; since: string };

const DAY = 86_400_000;
/**
 * Thay đổi Index của mỗi đội giữa mốc mới nhất và mốc gần nhất cách đó ít nhất `days` ngày.
 * Xếp từ tăng nhiều nhất tới giảm nhiều nhất. Đội không có mốc cũ thì bỏ.
 */
export function movers(points: RatingPoint[], days = 6): Mover[] {
  const byTeam = new Map<number, RatingPoint[]>();
  for (const p of points) byTeam.set(p.team_id, [...(byTeam.get(p.team_id) ?? []), p]);
  return [...byTeam.values()]
    .flatMap((list) => {
      const sorted = list.toSorted((a, b) => Date.parse(a.as_of) - Date.parse(b.as_of));
      const last = sorted.at(-1)!;
      const base = sorted.findLast((p) => Date.parse(p.as_of) <= Date.parse(last.as_of) - days * DAY);
      return base ? [{ team_id: last.team_id, rating: last.rating, rank: last.rank, change: last.rating - base.rating, since: base.as_of }] : [];
    })
    .sort((a, b) => b.change - a.change || a.team_id - b.team_id);
}

/** Chuỗi Index của một đội cho biểu đồ: mỗi ngày (UTC) giữ mốc cuối. */
export function ratingSeries(points: RatingPoint[]): { period: string; value: number }[] {
  const byDay = new Map<string, number>();
  for (const p of points.toSorted((a, b) => Date.parse(a.as_of) - Date.parse(b.as_of))) byDay.set(new Date(p.as_of).toISOString().slice(0, 10), p.rating);
  // Index chỉ đổi khi có kết quả mới, nên quãng nghỉ dài được nối bằng chính giá trị cũ, mỗi tuần một điểm.
  const out: { period: string; value: number }[] = [];
  for (const [period, value] of byDay) {
    const last = out.at(-1);
    if (last) for (let t = Date.parse(last.period) + 7 * DAY; t < Date.parse(period); t += 7 * DAY) out.push({ period: new Date(t).toISOString().slice(0, 10), value: last.value });
    out.push({ period, value });
  }
  return out;
}

export const signed = (x: number, locale: Locale) => {
  const n = Math.round(Math.abs(x));
  return n === 0 ? "0" : `${x > 0 ? "+" : "−"}${n.toLocaleString(locale === "vi" ? "vi-VN" : "en-GB")}`;
};

type Words = {
  thresholdsTitle: string;
  thresholdsIntro: (iterations: string) => string;
  threshold: Record<Threshold["kind"], (rank: number) => string>;
  points: (n: number) => string;
  range: (low: number, high: number) => string;
  playoffNote: (rank: number) => string;
  tieDeciderNote: string;
  thresholdsNote: string;
  ranksTitle: string;
  ranksIntro: string;
  team: string;
  likely: string;
  span: string;
  rankHead: (k: number) => string;
  cell: (team: string, rank: number, pct: string) => string;
  spanValue: (low: number, high: number) => string;
  moversTitle: string;
  moversIntro: (since: string) => string;
  up: string;
  down: string;
  indexPoints: (n: string) => string;
  indexTitle: string;
  indexNow: (rating: string, rank: number | null, total: number) => string;
  indexChange: (change: string, since: string) => string;
  indexHelp: string;
  indexNote: string;
  method: string;
  scheduleTitle: string;
  scheduleIntro: (n: number) => string;
  hardest: string;
  easiest: string;
  opponents: string;
  next: string;
  home: string;
  away: string;
};

const WORDS: Record<Locale, Words> = {
  vi: {
    thresholdsTitle: "Mốc điểm cuối mùa",
    thresholdsIntro: (n) => `Số điểm của đội về đích ở từng vị trí chốt, qua ${n} lần mô phỏng phần còn lại của mùa.`,
    threshold: { title: () => "Đội vô địch", top4: (r) => `Đội đứng thứ ${r} (suất top 4 cuối cùng)`, safety: (r) => `Đội đứng thứ ${r} (vị trí trụ hạng cuối cùng)` },
    points: (n) => `${n} điểm`,
    range: (low, high) => (low === high ? `gần như chắc chắn ${low}` : `8 trên 10 lần: từ ${low} tới ${high}`),
    tieDeciderNote: "Ở giải này, khi các đội bằng điểm ở ngôi vô địch, suất trụ hạng hoặc suất dự cúp châu Âu, điều lệ của liên đoàn cho đá trận quyết định. Mô phỏng không đá trận đó mà xếp theo thành tích đối đầu.",
    playoffNote: (r) => `Đội đứng thứ ${r} phải đá hai lượt với một đội hạng dưới để giữ suất. Mô phỏng không tính hai trận này: cột "xuống hạng" chỉ gồm các suất xuống thẳng.`,
    thresholdsNote: "Đây là số điểm của đội đứng ở vị trí đó, không phải lời bảo đảm: có điểm bằng mốc vẫn có thể thua vì hiệu số.",
    ranksTitle: "Mỗi đội có thể về đích ở đâu",
    ranksIntro: "Mỗi ô là xác suất đội về đích ở thứ hạng đó; ô càng đậm thì càng dễ xảy ra. Ô trống là dưới 1%.",
    team: "Đội", likely: "Dễ nhất", span: "Khoảng",
    rankHead: (k) => `Hạng ${k}`,
    cell: (team, rank, pct) => `${team} về hạng ${rank}: ${pct}`,
    spanValue: (low, high) => (low === high ? `${low}` : `${low}–${high}`),
    moversTitle: "Lucas Index: ai lên, ai xuống",
    moversIntro: (since) => `Thay đổi sức mạnh ước tính của từng đội kể từ ${since}.`,
    up: "Tăng nhiều nhất", down: "Giảm nhiều nhất",
    indexPoints: (n) => `${n} điểm`,
    indexTitle: "Lucas Index theo thời gian",
    indexNow: (rating, rank, total) => `Lucas Index hiện tại: ${rating}${rank ? `, đứng thứ ${rank} trong ${total} đội của giải` : ""}.`,
    indexChange: (change, since) => `Thay đổi ${change} điểm kể từ ${since}.`,
    indexHelp: "Dùng phím mũi tên trái phải để xem từng mốc.",
    indexNote: "Lucas Index là sức mạnh ước tính của đội, cập nhật sau mỗi kết quả. Trung bình giải quanh 1500; cao hơn là mạnh hơn.",
    method: "Cách tính",
    scheduleTitle: "Lịch sắp tới: ai khó, ai nhẹ",
    scheduleIntro: (n) => `Lucas Index trung bình của đối thủ trong ${n} trận sắp tới của mỗi đội. Chưa tính lợi thế sân nhà.`,
    hardest: "Lịch khó nhất", easiest: "Lịch nhẹ nhất", opponents: "Đối thủ sắp tới", next: "Đối thủ sắp tới và Lucas Index của họ", home: "sân nhà", away: "sân khách",
  },
  en: {
    thresholdsTitle: "Points targets",
    thresholdsIntro: (n) => `Points of the team finishing in each key position, across ${n} simulations of the rest of the season.`,
    threshold: { title: () => "Champions", top4: (r) => `Team finishing ${ordinal(r)} (last top-four place)`, safety: (r) => `Team finishing ${ordinal(r)} (last safe place)` },
    points: (n) => `${n} points`,
    range: (low, high) => (low === high ? `almost certainly ${low}` : `8 times in 10: between ${low} and ${high}`),
    tieDeciderNote: "In this league, the federation rules send teams level on points for the title, for survival or for a European place to a deciding match. The simulation does not play that match and ranks them on head-to-head results instead.",
    playoffNote: (r) => `The team finishing ${ordinal(r)} plays a two-legged tie against a lower-division side to stay up. The simulation does not include those matches: the "relegated" column covers direct relegation only.`,
    thresholdsNote: "These are the points of whoever finishes in that position, not a guarantee: a team level on points can still lose out on goal difference.",
    ranksTitle: "Where each team could finish",
    ranksIntro: "Each cell is the chance of finishing in that position; the darker the cell, the likelier. Blank cells are below 1%.",
    team: "Team", likely: "Likeliest", span: "Range",
    rankHead: (k) => `Position ${k}`,
    cell: (team, rank, pct) => `${team} finishing ${ordinal(rank)}: ${pct}`,
    spanValue: (low, high) => (low === high ? `${low}` : `${low}–${high}`),
    moversTitle: "Lucas Index: risers and fallers",
    moversIntro: (since) => `Change in each team's estimated strength since ${since}.`,
    up: "Biggest risers", down: "Biggest fallers",
    indexPoints: (n) => `${n} pts`,
    indexTitle: "Lucas Index over time",
    indexNow: (rating, rank, total) => `Current Lucas Index: ${rating}${rank ? `, ${ordinal(rank)} of ${total} teams in the league` : ""}.`,
    indexChange: (change, since) => `A change of ${change} points since ${since}.`,
    indexHelp: "Use the left and right arrow keys to step through the readings.",
    indexNote: "The Lucas Index is the team's estimated strength, updated after every result. The league average sits around 1500; higher is stronger.",
    method: "How it is calculated",
    scheduleTitle: "The run ahead: who has it hard",
    scheduleIntro: (n) => `Average Lucas Index of each team's next ${n} opponents. Home advantage is not included.`,
    hardest: "Hardest runs", easiest: "Easiest runs", opponents: "Next opponents", next: "Next opponents and their Lucas Index", home: "home", away: "away",
  },
};

function ordinal(n: number) {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${tail}`;
}

export const summaryText = (locale: Locale) => WORDS[locale];
