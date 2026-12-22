export type ScoreModel = {
  /** Xác suất tỉ số, chỉ số = bàn chủ nhà × size + bàn đội khách. Tổng bằng 1. */
  p: Float64Array;
  size: number;
};

/** Phân phối tỉ số Poisson, điều chỉnh các tỉ số thấp theo Dixon–Coles bằng `rho` (0 = hai đội độc lập). */
export function scoreModel(homeGoals: number, awayGoals: number, rho = 0, maxGoals = 12): ScoreModel {
  for (const x of [homeGoals, awayGoals]) {
    if (!Number.isFinite(x) || x <= 0 || x > 8) throw new Error("Bàn thắng kỳ vọng phải trong khoảng (0, 8]");
  }
  const size = maxGoals + 1;
  const dist = (mean: number) => {
    const xs = [Math.exp(-mean)];
    for (let k = 1; k < size; k++) xs.push((xs[k - 1]! * mean) / k);
    return xs;
  };
  const h = dist(homeGoals);
  const a = dist(awayGoals);
  const tau = [1 - homeGoals * awayGoals * rho, 1 + homeGoals * rho, 1 + awayGoals * rho, 1 - rho];
  if (tau.some((x) => x < 0)) throw new Error("rho nằm ngoài khoảng hợp lệ");

  const p = new Float64Array(size * size);
  let total = 0;
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const v = h[i]! * a[j]! * (i < 2 && j < 2 ? tau[i * 2 + j]! : 1);
      p[i * size + j] = v;
      total += v;
    }
  }
  for (let k = 0; k < p.length; k++) p[k]! /= total;
  return { p, size };
}

export function outcomeProbabilities({ p, size }: ScoreModel): { p_home: number; p_draw: number; p_away: number } {
  const out = { p_home: 0, p_draw: 0, p_away: 0 };
  p.forEach((v, k) => {
    const diff = Math.floor(k / size) - (k % size);
    out[diff > 0 ? "p_home" : diff === 0 ? "p_draw" : "p_away"] += v;
  });
  return out;
}

export function topScorelines({ p, size }: ScoreModel, count: number): { home: number; away: number; p: number }[] {
  return Array.from(p, (v, k) => ({ home: Math.floor(k / size), away: k % size, p: v }))
    .sort((x, y) => y.p - x.p)
    .slice(0, count);
}

/** Trả hàm rút tỉ số ngẫu nhiên từ phân phối, dùng bộ sinh số có hạt giống. */
export function scoreSampler({ p, size }: ScoreModel): (random: () => number) => [home: number, away: number] {
  const cumulative = new Float64Array(p.length);
  let sum = 0;
  p.forEach((v, k) => (cumulative[k] = sum += v));
  return (random) => {
    const u = random() * sum;
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid]! > u) hi = mid;
      else lo = mid + 1;
    }
    return [Math.floor(lo / size), lo % size];
  };
}
