import type { Locale } from "./i18n.ts";

/** Một dòng độ quan trọng như cơ sở dữ liệu trả về: xác suất một đội đạt một suất, tách theo kết quả của trận. */
export type Stake = { match_id: number; team_id: number; kind: string; p_if_home: number | null; p_if_draw: number | null; p_if_away: number | null; n_home: number; n_draw: number; n_away: number };
export type StakeKind = "title" | "top4" | "relegation";
/** Nhìn từ phía một đội: nếu đội này thắng, hoà, thua thì xác suất đạt suất là bao nhiêu. null = nhánh có quá ít lần mô phỏng để tin. */
export type StakeLine = { team_id: number; kind: StakeKind; win: number | null; draw: number | null; lose: number | null; swing: number };

/** Dưới ngần này lần mô phỏng thì một nhánh chưa đủ để nói (sai số có thể tới vài điểm phần trăm). */
export const MIN_BRANCH = 300;
/** Chênh lệch thắng–thua nhỏ hơn mức này coi như trận không làm đổi cục diện. */
export const MIN_SWING = 0.03;
const KINDS: StakeKind[] = ["title", "top4", "relegation"];

/** Các dòng đáng nói của một trận, dòng chênh lệch lớn nhất đứng đầu. `homeTeamId` để biết "chủ nhà thắng" là thắng hay thua của đội nào. */
export function stakeLines(rows: Stake[], homeTeamId: number): StakeLine[] {
  const lines: StakeLine[] = [];
  for (const r of rows) {
    if (!KINDS.includes(r.kind as StakeKind)) continue;
    const atHome = r.team_id === homeTeamId;
    const branch = (p: number | null, n: number) => (p !== null && n >= MIN_BRANCH ? p : null);
    const win = atHome ? branch(r.p_if_home, r.n_home) : branch(r.p_if_away, r.n_away);
    const lose = atHome ? branch(r.p_if_away, r.n_away) : branch(r.p_if_home, r.n_home);
    if (win === null || lose === null) continue;
    const swing = Math.abs(win - lose);
    if (swing < MIN_SWING) continue;
    lines.push({ team_id: r.team_id, kind: r.kind as StakeKind, win, draw: branch(r.p_if_draw, r.n_draw), lose, swing });
  }
  return lines.sort((a, b) => b.swing - a.swing || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.team_id - b.team_id);
}

/** Các trận của vòng sớm nhất còn trận chưa đá (theo trận có giờ bóng lăn sớm nhất). Trận không ghi vòng thì giữ cả danh sách. */
export function nextRound<M extends { round: string | null; kickoff_at: string }>(matches: M[]): M[] {
  const first = [...matches].sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at))[0];
  return first?.round == null ? matches : matches.filter((m) => m.round === first.round);
}

/** Xếp các trận theo dòng chênh lệch lớn nhất của mỗi trận; trận không có dòng nào đáng nói thì bỏ. */
export function rankByStakes<M extends { id: number; home_team_id: number }>(matches: M[], stakes: Map<number, Stake[]>): { match: M; lines: StakeLine[] }[] {
  return matches
    .map((match) => ({ match, lines: stakeLines(stakes.get(match.id) ?? [], match.home_team_id) }))
    .filter((x) => x.lines.length > 0)
    .sort((a, b) => b.lines[0]!.swing - a.lines[0]!.swing || a.match.id - b.match.id);
}

const percent = (p: number) => {
  const x = Math.round(p * 100);
  return p > 0 && x === 0 ? "<1%" : p < 1 && x === 100 ? ">99%" : `${x}%`;
};

type StakesText = {
  title: string;
  intro: string;
  matchTitle: string;
  matchIntro: (iterations: string) => string;
  none: string;
  columns: { what: string; win: string; draw: string; lose: string };
  what: (team: string, kind: StakeKind) => string;
  sentence: (team: string, line: StakeLine) => string;
  note: string;
};

const TEXT: Record<Locale, StakesText> = {
  vi: {
    title: "Trận đáng xem nhất vòng tới",
    intro: "Xếp theo mức mà kết quả một trận làm đổi khả năng vô địch, vào top 4 hay xuống hạng của hai đội, tính từ cùng lần mô phỏng cả mùa.",
    matchTitle: "Trận này đáng giá bao nhiêu",
    matchIntro: (n) => `Trong ${n} lần đá thử phần còn lại của mùa, chúng tôi tách riêng những lần trận này kết thúc theo từng kết quả, rồi xem hai đội về đích ở đâu.`,
    none: "Theo mô phỏng, kết quả trận này gần như không làm đổi khả năng vô địch, vào top 4 hay xuống hạng của hai đội.",
    columns: { what: "Khả năng", win: "Nếu thắng", draw: "Nếu hoà", lose: "Nếu thua" },
    what: (team, kind) => `${team} ${{ title: "vô địch", top4: "vào top 4", relegation: "xuống hạng" }[kind]}`,
    sentence: (team, l) =>
      `Khả năng ${team} ${{ title: "vô địch", top4: "vào top 4", relegation: "xuống hạng" }[l.kind]} là ${percent(l.win!)} nếu thắng và ${percent(l.lose!)} nếu thua.`,
    note: "Chênh lệch gồm cả điểm số của trận và việc một trận thắng cho thấy đội có thể mạnh hơn mô hình đang nghĩ. Đây là xác suất từ mô phỏng, sai số có thể tới vài điểm phần trăm. Không phải lời khuyên đặt cược.",
  },
  en: {
    title: "Next round: the matches that matter most",
    intro: "Ranked by how much one result shifts the two teams' chances of the title, a top-four finish or relegation, using the same season simulation.",
    matchTitle: "What this match is worth",
    matchIntro: (n) => `Out of ${n} simulated runs of the rest of the season, we separate those where this match ends each way and see where the two teams finish.`,
    none: "In the simulation, this result barely changes either team's chances of the title, a top-four finish or relegation.",
    columns: { what: "Chance", win: "With a win", draw: "With a draw", lose: "With a defeat" },
    what: (team, kind) => `${team} ${{ title: "win the title", top4: "finish in the top four", relegation: "are relegated" }[kind]}`,
    sentence: (team, l) =>
      `${team}'s chance of ${{ title: "winning the title", top4: "a top-four finish", relegation: "relegation" }[l.kind]} is ${percent(l.win!)} with a win and ${percent(l.lose!)} with a defeat.`,
    note: "The gap reflects both the points at stake and the fact that a win suggests the team may be stronger than the model thinks. These are simulated probabilities and can be off by a few percentage points. They are not betting advice.",
  },
};

export const stakesText = (locale: Locale) => TEXT[locale];
export const stakePercent = (p: number | null) => (p === null ? "–" : percent(p));
