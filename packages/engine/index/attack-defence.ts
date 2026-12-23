export type GoalsMatch = { home_team_id: number; away_team_id: number; home_score: number; away_score: number };
export type Strength = {
  team_id: number;
  /** Hệ số ghi bàn so với đội trung bình của giải, đã chỉnh theo đối thủ và sân. 1,20 = ghi nhiều hơn 20%. */
  attack: number;
  /** Hệ số thủng lưới so với đội trung bình. 0,80 = thủng ít hơn 20%. Càng thấp càng tốt. */
  concede: number;
  played: number;
};
export type Strengths = { teams: Strength[]; home_goals: number; away_goals: number; matches: number };

/** Mỗi đội được cộng thêm chừng này "bàn giả" ở mức trung bình, để vài trận đầu mùa không cho ra con số cực đoan. Chọn bằng kiểm lại trên mùa 2025/26 của năm giải: 20 cho sai số đoán bàn thấp nhất trong các mức 0–40. */
export const PRIOR_GOALS = 20;

/**
 * Tách sức công và sức thủ của từng đội từ tỉ số các trận đã đá (mô hình Poisson kiểu Maher):
 * bàn kỳ vọng của chủ nhà = bàn sân nhà trung bình × công(chủ) × thủ(khách), và tương tự cho đội khách.
 * Giải bằng lặp điểm bất động; mỗi hệ số bị kéo về 1 bởi `prior` bàn giả. Hàm thuần, cùng đầu vào cho cùng kết quả.
 */
export function attackDefence(teamIds: number[], matches: GoalsMatch[], prior = PRIOR_GOALS): Strengths | null {
  const ids = new Set(teamIds);
  const used = matches.filter((m) => ids.has(m.home_team_id) && ids.has(m.away_team_id));
  if (used.length === 0) return null;
  const home = used.reduce((s, m) => s + m.home_score, 0) / used.length;
  const away = used.reduce((s, m) => s + m.away_score, 0) / used.length;
  if (home <= 0 || away <= 0) return null;
  const attack = new Map(teamIds.map((t) => [t, 1]));
  const concede = new Map(teamIds.map((t) => [t, 1]));
  const scored = new Map(teamIds.map((t) => [t, 0]));
  const conceded = new Map(teamIds.map((t) => [t, 0]));
  const played = new Map(teamIds.map((t) => [t, 0]));
  for (const m of used) {
    scored.set(m.home_team_id, scored.get(m.home_team_id)! + m.home_score);
    scored.set(m.away_team_id, scored.get(m.away_team_id)! + m.away_score);
    conceded.set(m.home_team_id, conceded.get(m.home_team_id)! + m.away_score);
    conceded.set(m.away_team_id, conceded.get(m.away_team_id)! + m.home_score);
    for (const t of [m.home_team_id, m.away_team_id]) played.set(t, played.get(t)! + 1);
  }
  const normalise = (xs: Map<number, number>) => {
    const mean = Math.exp([...xs.values()].reduce((s, v) => s + Math.log(v), 0) / xs.size);
    for (const [t, v] of xs) xs.set(t, v / mean);
  };
  for (let round = 0; round < 60; round++) {
    const forAttack = new Map(teamIds.map((t) => [t, 0]));
    const forConcede = new Map(teamIds.map((t) => [t, 0]));
    for (const m of used) {
      forAttack.set(m.home_team_id, forAttack.get(m.home_team_id)! + home * concede.get(m.away_team_id)!);
      forAttack.set(m.away_team_id, forAttack.get(m.away_team_id)! + away * concede.get(m.home_team_id)!);
      forConcede.set(m.home_team_id, forConcede.get(m.home_team_id)! + away * attack.get(m.away_team_id)!);
      forConcede.set(m.away_team_id, forConcede.get(m.away_team_id)! + home * attack.get(m.home_team_id)!);
    }
    let moved = 0;
    for (const t of teamIds) {
      const a = (scored.get(t)! + prior) / (forAttack.get(t)! + prior);
      const c = (conceded.get(t)! + prior) / (forConcede.get(t)! + prior);
      moved = Math.max(moved, Math.abs(a - attack.get(t)!), Math.abs(c - concede.get(t)!));
      attack.set(t, a);
      concede.set(t, c);
    }
    normalise(attack);
    normalise(concede);
    if (moved < 1e-9) break;
  }
  return {
    teams: teamIds.map((t) => ({ team_id: t, attack: attack.get(t)!, concede: concede.get(t)!, played: played.get(t)! })),
    home_goals: home, away_goals: away, matches: used.length,
  };
}
