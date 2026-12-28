import type { SupabaseClient } from "@supabase/supabase-js";
import { realRate } from "../packages/engine/finance/derived.ts";
import { yearOnYear, type Indicator, type Point } from "./indicator-view.ts";
import { GAPS, rateGap } from "./rate-gap.ts";

/**
 * Đọc chỉ số từ cơ sở dữ liệu và dựng các chuỗi hiển thị. Tách khỏi `indicators.ts` để việc vẽ thẻ ảnh lúc dựng trang
 * (chạy bằng Node, ngoài Next.js) dùng chung đúng một cách đọc với trang.
 */
/** sample: số bịa có nhãn; snapshot: số thật chụp một lần để xem thử; live: từ cơ sở dữ liệu. */
/** `level` = chuỗi chỉ số gốc, chỉ có ở chỉ số hiện dạng so với cùng kỳ. */
/** `derived` = chỉ số Sports Finance Radar tự tính từ các chuỗi khác; khi đó `sources` liệt kê các nguồn gốc. */
export type IndicatorData = { indicator: Indicator; points: Point[]; fetched_at: string; mode: "sample" | "snapshot" | "live"; derived?: { sources: Indicator["source"][] }; level?: Point[] };
export type Raw = Omit<IndicatorData, "mode">;

const ROWS = 400; // đủ hơn một năm dữ liệu ngày
function fail(what: string, message: string): never {
  throw new Error(`Supabase: không đọc được ${what}: ${message}`);
}

const PAGE = 1000;
/** `since`: đọc mọi kỳ từ ngày này thay vì chỉ các kỳ gần nhất; dùng khi kiểm bài cũ nhắc tới số đã ra khỏi khung hiển thị. */
export async function fromDb(client: SupabaseClient, since?: string): Promise<Raw[]> {
  const { data, error } = await client
    .from("indicators")
    .select("id,slug_vi,slug_en,name_vi,name_en,description_vi,description_en,unit,decimals,frequency,transform,source:data_sources!inner(name,terms_url,attribution)")
    .order("id")
    .overrideTypes<(Indicator & { id: number })[], { merge: false }>();
  if (error) fail("chỉ số", error.message);
  return Promise.all(
    data.map(async (indicator) => {
      const read = async (from: number, size: number) => {
        const all = client.from("current_observations").select("period,value,fetched_at").eq("indicator_id", indicator.id);
        const { data: page, error: e } = await (since ? all.gte("period", since) : all).order("period", { ascending: false }).range(from, from + size - 1);
        if (e) fail(`số liệu ${indicator.slug_vi}`, e.message);
        return page;
      };
      const rows = await read(0, since ? PAGE : ROWS);
      if (since) for (let last = rows.length; last === PAGE; ) { const page = await read(rows.length, PAGE); rows.push(...page); last = page.length; }
      const points = rows.map((r) => ({ period: String(r.period), value: Number(r.value) })).reverse();
      return { indicator, points, fetched_at: rows.map((r) => String(r.fetched_at)).sort().at(-1) ?? "" };
    }),
  );
}

const GAP_WORDS = {
  policy: {
    name_vi: "Chênh lệch lãi suất Mỹ và euro", name_en: "US–euro area rate gap",
    description_vi: "Lãi suất quỹ liên bang Mỹ trừ lãi suất tiền gửi của Ngân hàng Trung ương châu Âu, tính bằng điểm phần trăm. Số dương nghĩa là lãi suất ngắn hạn ở Mỹ cao hơn ở khu vực đồng euro.",
    description_en: "The US federal funds rate minus the European Central Bank's deposit rate, in percentage points. A positive figure means short-term rates are higher in the US than in the euro area.",
  },
  yields: {
    name_vi: "Chênh lệch lợi suất 2 năm Mỹ và euro", name_en: "US–euro area 2-year yield gap",
    description_vi: "Lợi suất trái phiếu Kho bạc Mỹ 2 năm trừ lợi suất 2 năm của các chính phủ hạng AAA trong khu vực đồng euro, tính bằng điểm phần trăm. Hai nguồn tính lợi suất hơi khác nhau, vì vậy hãy nhìn mức thay đổi hơn là chữ số lẻ cuối cùng.",
    description_en: "The US 2-year Treasury yield minus the 2-year yield of AAA-rated euro area governments, in percentage points. The two sources calculate yields slightly differently, so read the changes rather than the last hundredth of a point.",
  },
} as const;
/** Chênh lệch Mỹ trừ khu vực đồng euro theo ngày: lãi suất chính sách và lợi suất 2 năm. Thiếu một bên thì không có chỉ số đó. */
function gapIndicators(items: IndicatorData[]): IndicatorData[] {
  return GAPS.flatMap((g) => {
    const us = items.find((x) => x.indicator.slug_en === g.us), euro = items.find((x) => x.indicator.slug_en === g.euro);
    if (!us || !euro) return [];
    return [{
      indicator: { ...g.indicator, ...GAP_WORDS[g.key], unit: "%", decimals: 2, frequency: "daily" as const, transform: "none" as const, source: { name: "Sports Finance Radar", terms_url: us.indicator.source.terms_url, attribution: null } },
      points: rateGap(us.points, euro.points),
      fetched_at: [us.fetched_at, euro.fetched_at].sort().at(-1) ?? "",
      mode: us.mode,
      derived: { sources: [us.indicator.source, euro.indicator.source] },
    }];
  });
}

/** Lãi suất thực. Chỉ có khi cả hai chuỗi gốc đều có mặt; không lưu vào cơ sở dữ liệu vì dựng lại được bất cứ lúc nào. */
function realRateIndicator(items: IndicatorData[]): IndicatorData[] {
  const rate = items.find((x) => x.indicator.slug_en === "fed-funds-rate");
  const inflation = items.find((x) => x.indicator.slug_en === "us-inflation");
  if (!rate || !inflation) return [];
  return [{
    indicator: {
      slug_vi: "lai-suat-thuc-my", slug_en: "us-real-interest-rate", name_vi: "Lãi suất thực của Mỹ", name_en: "US real interest rate",
      description_vi: "Lãi suất quỹ liên bang trung bình của tháng trừ lạm phát so với cùng kỳ của tháng đó. Số dương nghĩa là lãi suất đang cao hơn tốc độ tăng giá. Đây là phép trừ nhìn lại, không phải lãi suất thực theo kỳ vọng lạm phát.",
      description_en: "The month's average federal funds rate minus that month's year-on-year inflation. A positive figure means rates are above the pace of price rises. This is a backward-looking subtraction, not a real rate based on expected inflation.",
      unit: "%", decimals: 1, frequency: "monthly", transform: "none",
      source: { name: "Sports Finance Radar", terms_url: rate.indicator.source.terms_url, attribution: null },
    },
    points: realRate(rate.points, inflation.points),
    fetched_at: [rate.fetched_at, inflation.fetched_at].sort().at(-1) ?? "",
    mode: rate.mode,
    derived: { sources: [rate.indicator.source, inflation.indicator.source] },
  }];
}

/** Từ chuỗi thô ra chuỗi hiển thị: đổi sang so với cùng kỳ nếu chỉ số khai báo vậy, thêm chỉ số tự tính, bỏ chuỗi quá ngắn. */
export function buildIndicators(raw: Raw[], mode: IndicatorData["mode"]): IndicatorData[] {
  const direct = raw.map((x) => ({ ...x, mode, points: x.indicator.transform === "yoy" ? yearOnYear(x.points) : x.points, ...(x.indicator.transform === "yoy" ? { level: x.points } : {}) }) as IndicatorData);
  return [...direct, ...realRateIndicator(direct), ...gapIndicators(direct)].filter((x) => x.points.length >= 2);
}
