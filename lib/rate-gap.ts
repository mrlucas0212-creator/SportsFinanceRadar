import { formatPeriod, formatValue, MAX_GAP_DAYS, pointYearAgo, type Point } from "./indicator-view.ts";

export const GAP_INDICATOR = { slug_vi: "chenh-lech-lai-suat-my-euro", slug_en: "us-euro-rate-gap" } as const;
export const YIELD_GAP_INDICATOR = { slug_vi: "chenh-lech-loi-suat-2-nam-my-euro", slug_en: "us-euro-2-year-yield-gap" } as const;
/** Hai chênh lệch Mỹ trừ khu vực đồng euro, và chuỗi gốc (`slug_en`) của mỗi bên. Lợi suất đứng trước vì nó đi sát tỉ giá hơn. */
export const GAPS = [
  { key: "yields", indicator: YIELD_GAP_INDICATOR, us: "us-2-year-yield", euro: "euro-area-2-year-yield" },
  { key: "policy", indicator: GAP_INDICATOR, us: "fed-funds-rate", euro: "ecb-deposit-rate" },
] as const;

/** Lãi suất Mỹ trừ lãi suất khu vực đồng euro, ở những ngày có cả hai. Không nối ngày thiếu. */
export function rateGap(us: Point[], euro: Point[]): Point[] {
  const at = new Map(euro.map((p) => [p.period, p.value]));
  return us.flatMap((p) => { const e = at.get(p.period); return e === undefined ? [] : [{ period: p.period, value: Number((p.value - e).toFixed(4)) }]; });
}

export type GapStory = { period: string; us: number; euro: number; gap: number; past: { period: string; gap: number; pair: { from: number; to: number } } | null };

const DAY = 86_400_000;
/** Số cuối cùng tính tới `day`, không cũ quá mười ngày. */
const upTo = (points: Point[], day: string) => {
  const p = points.filter((x) => x.period <= day).at(-1);
  return p && Date.parse(day) - Date.parse(p.period) <= MAX_GAP_DAYS.daily * DAY ? p : null;
};

/** Khoảng cách hôm nay, một năm trước, và tỉ giá ở đúng hai thời điểm đó. */
export function gapStory(us: Point[], euro: Point[], pair: Point[]): GapStory | null {
  const gaps = rateGap(us, euro), last = gaps.at(-1);
  if (!last) return null;
  const value = (s: Point[]) => s.find((p) => p.period === last.period)!.value;
  const before = pointYearAgo(gaps, MAX_GAP_DAYS.daily);
  const [from, to] = [before && upTo(pair, before.period), upTo(pair, last.period)];
  return { period: last.period, us: value(us), euro: value(euro), gap: last.value, past: before && from && to ? { period: before.period, gap: before.value, pair: { from: from.value, to: to.value } } : null };
}

/** Khoảng cách rộng ra (`wider`), hẹp lại, hay gần như không đổi; và nó có đi đúng chiều sách vở với tỉ giá không. */
export function readGap(past: NonNullable<GapStory["past"]>, gap: number) {
  const moved = Number((gap - past.gap).toFixed(2)), pair = (past.pair.to / past.pair.from - 1) * 100;
  const way = Math.abs(moved) < 0.1 ? "flat" as const : moved > 0 ? "wider" as const : "narrower" as const;
  return { way, moved, pair, textbook: way === "flat" || Math.abs(pair) < 0.5 ? null : (way === "wider") === pair < 0 };
}

/** Đo một lần trên số từ 7/2000 tới 12/2026, từng khoảng 12 tháng; khoảng 95% là 44–70% nên chưa phân biệt được với 50%. */
export const HIT = 56;
/** Lợi suất 2 năm, đo trên số từ 9/2004 tới 12/2026: khoảng 95% là 58–80% nên khác 50%; nửa sau giai đoạn yếu hơn. Báo trước một tháng thì không đạt (54%). */
export const YIELD_HIT = 70;
export const YIELD_LATER = 61;

export const GAP_TEXT = {
  vi: {
    title: "Lãi suất hai bên",
    change(s: GapStory) {
      if (!s.past) return null;
      const r = readGap(s.past, s.gap), pair = Math.abs(r.pair) < 0.05 ? "gần như đứng yên" : `${r.pair > 0 ? "tăng" : "giảm"} ${formatValue(Math.abs(r.pair), 1, "vi")}%`;
      const size = formatValue(Math.abs(r.moved), 2, "vi");
      const moved = { flat: "gần như không đổi", wider: `nghiêng thêm ${size} điểm về phía đồng đô la`, narrower: `nghiêng thêm ${size} điểm về phía đồng euro` }[r.way];
      const end = r.textbook === null ? "" : r.textbook ? " Tỉ giá đi đúng chiều người ta hay nói: lãi suất nghiêng về bên nào thì đồng tiền bên đó mạnh lên." : " Tỉ giá đi ngược điều người ta hay nói, rằng lãi suất nghiêng về bên nào thì đồng tiền bên đó mạnh lên.";
      return `So với một năm trước, chênh lệch ${moved}, còn EUR/USD ${pair}.${end}`;
    },
    yields: {
      title: "Lợi suất 2 năm",
      now: (s: GapStory) => `Ngày ${formatPeriod(s.period, "daily", "vi")}, lợi suất trái phiếu 2 năm của Mỹ là ${formatValue(s.us, 2, "vi")}%, của khu vực đồng euro là ${formatValue(s.euro, 2, "vi")}%. ${s.gap >= 0 ? "Mỹ" : "Khu vực đồng euro"} cao hơn ${formatValue(Math.abs(s.gap), 2, "vi")} điểm phần trăm.`,
      measured: `Xét từng khoảng 12 tháng từ năm 2004 tới cuối 2026, chênh lệch này nghiêng về bên nào thì đồng tiền bên đó mạnh lên trong ${YIELD_HIT}% số lần; riêng nửa sau của giai đoạn còn ${YIELD_LATER}%. Nhưng đi cùng không phải là báo trước: chênh lệch vừa đổi không cho biết tháng sau tỉ giá đi hướng nào, nên Radar AI không dùng nó cho câu hỏi EUR/USD.`,
      link: "Xem chênh lệch lợi suất 2 năm Mỹ và khu vực đồng euro",
    },
    policy: {
      title: "Lãi suất ngắn hạn",
      now: (s: GapStory) => `Ngày ${formatPeriod(s.period, "daily", "vi")}, lãi suất Mỹ là ${formatValue(s.us, 2, "vi")}%, của khu vực đồng euro là ${formatValue(s.euro, 2, "vi")}%. ${s.gap >= 0 ? "Mỹ" : "Khu vực đồng euro"} cao hơn ${formatValue(Math.abs(s.gap), 2, "vi")} điểm phần trăm.`,
      measured: `Đừng dựa nhiều vào quy tắc đó. Tính theo từng khoảng 12 tháng từ năm 2000 tới cuối 2026, nó chỉ đúng ${HIT}% số lần, chưa khác rõ với tung đồng xu. Chênh lệch lãi suất cũng không báo trước tháng sau tỉ giá đi hướng nào, nên Radar AI không dùng nó cho câu hỏi EUR/USD.`,
      link: "Xem chênh lệch lãi suất Mỹ và khu vực đồng euro",
    },
  },
  en: {
    title: "Interest rates on both sides",
    change(s: GapStory) {
      if (!s.past) return null;
      const r = readGap(s.past, s.gap), pair = Math.abs(r.pair) < 0.05 ? "barely moved" : `${r.pair > 0 ? "rose" : "fell"} ${formatValue(Math.abs(r.pair), 1, "en")}%`;
      const size = formatValue(Math.abs(r.moved), 2, "en");
      const moved = { flat: "has barely changed", wider: `has shifted ${size} points in the dollar's favor`, narrower: `has shifted ${size} points in the euro's favor` }[r.way];
      const end = r.textbook === null ? "" : r.textbook ? " That fits the common view that a currency gains when rates move its way." : " That is the opposite of the common view that a currency gains when rates move its way.";
      return `Over the past year the gap ${moved}, while EUR/USD ${pair}.${end}`;
    },
    yields: {
      title: "2-year yields",
      now: (s: GapStory) => `On ${formatPeriod(s.period, "daily", "en")}, the US 2-year yield was ${formatValue(s.us, 2, "en")}% and the euro area one ${formatValue(s.euro, 2, "en")}%. The ${s.gap >= 0 ? "US" : "euro area"} yield is ${formatValue(Math.abs(s.gap), 2, "en")} percentage points higher.`,
      measured: `Across 12-month stretches from 2004 to the end of 2026, the currency this gap moved toward gained ${YIELD_HIT}% of the time, though only ${YIELD_LATER}% in the later half. Moving together is not the same as leading: a shift in the gap has not told us where the rate goes the following month, so Radar AI leaves it out of its EUR/USD question.`,
      link: "See the gap between US and euro area 2-year yields",
    },
    policy: {
      title: "Overnight rates",
      now: (s: GapStory) => `On ${formatPeriod(s.period, "daily", "en")}, the US rate was ${formatValue(s.us, 2, "en")}% and the euro area rate ${formatValue(s.euro, 2, "en")}%. The ${s.gap >= 0 ? "US" : "euro area"} rate is ${formatValue(Math.abs(s.gap), 2, "en")} percentage points higher.`,
      measured: `Do not lean on that rule too hard. Across 12-month stretches from 2000 to the end of 2026, it held only ${HIT}% of the time, not clearly better than a coin toss. Nor did the gap signal which way the rate would go in the following month, so Radar AI leaves it out of its EUR/USD question.`,
      link: "See the gap between US and euro area rates",
    },
  },
} as const;
