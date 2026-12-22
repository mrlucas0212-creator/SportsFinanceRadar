import "server-only";
import { readFile } from "node:fs/promises";
import { cache } from "react";
import { db, fail } from "./db";
import { realRate } from "@/packages/engine/finance/derived";
import { yearOnYear, type Indicator, type Point } from "./indicator-view";

/** sample: số bịa có nhãn; snapshot: số thật chụp một lần để xem thử; live: từ cơ sở dữ liệu. */
/** `derived` = chỉ số Lucas Sport tự tính từ các chuỗi khác; khi đó `sources` liệt kê các nguồn gốc. */
export type IndicatorData = { indicator: Indicator; points: Point[]; fetched_at: string; mode: "sample" | "snapshot" | "live"; derived?: { sources: Indicator["source"][] } };
type Raw = Omit<IndicatorData, "mode">;

const ROWS = 400; // đủ hơn một năm dữ liệu ngày

function sample(): Raw[] {
  const base = { description_vi: "Chỉ số giả để xem giao diện.", description_en: "A made-up series to preview the layout.", transform: "none" as const,
    source: { name: "Dữ liệu mẫu / Sample data", terms_url: "/", attribution: null } };
  const series = (n: number, step: (i: number) => string, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ period: step(i), value: f(i) }));
  return [
    { indicator: { ...base, slug_vi: "chi-so-mau-ngay", slug_en: "sample-daily", name_vi: "[Mẫu] Chỉ số ngày", name_en: "[Sample] Daily series", unit: "%", decimals: 2, frequency: "daily" },
      points: series(380, (i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), (i) => 5 + Math.sin(i / 40)), fetched_at: "2026-01-20T00:00:00Z" },
    { indicator: { ...base, slug_vi: "chi-so-mau-thang", slug_en: "sample-monthly", name_vi: "[Mẫu] Chỉ số tháng", name_en: "[Sample] Monthly series", unit: "%", decimals: 1, frequency: "monthly" },
      points: series(30, (i) => new Date(Date.UTC(2023, i, 1)).toISOString().slice(0, 10), (i) => 3 + Math.cos(i / 5)).filter((_, i) => i !== 14), fetched_at: "2026-01-20T00:00:00Z" },
  ];
}

async function fromDb(client: NonNullable<typeof db>): Promise<Raw[]> {
  const { data, error } = await client
    .from("indicators")
    .select("id,slug_vi,slug_en,name_vi,name_en,description_vi,description_en,unit,decimals,frequency,transform,source:data_sources!inner(name,terms_url,attribution)")
    .order("id")
    .overrideTypes<(Indicator & { id: number })[], { merge: false }>();
  if (error) fail("chỉ số", error.message);
  return Promise.all(
    data.map(async (indicator) => {
      const { data: rows, error: e } = await client
        .from("current_observations")
        .select("period,value,fetched_at")
        .eq("indicator_id", indicator.id)
        .order("period", { ascending: false })
        .limit(ROWS);
      if (e) fail(`số liệu ${indicator.slug_vi}`, e.message);
      const points = rows.map((r) => ({ period: String(r.period), value: Number(r.value) })).reverse();
      return { indicator, points, fetched_at: rows.map((r) => String(r.fetched_at)).sort().at(-1) ?? "" };
    }),
  );
}

/** Chỉ số tự tính. Chỉ có khi cả hai chuỗi gốc đều có mặt; không lưu vào cơ sở dữ liệu vì dựng lại được bất cứ lúc nào. */
function derivedIndicators(items: IndicatorData[]): IndicatorData[] {
  const rate = items.find((x) => x.indicator.slug_en === "fed-funds-rate");
  const inflation = items.find((x) => x.indicator.slug_en === "us-inflation");
  if (!rate || !inflation) return [];
  return [{
    indicator: {
      slug_vi: "lai-suat-thuc-my", slug_en: "us-real-interest-rate", name_vi: "Lãi suất thực của Mỹ", name_en: "US real interest rate",
      description_vi: "Lãi suất quỹ liên bang trung bình của tháng trừ lạm phát so với cùng kỳ của tháng đó. Số dương nghĩa là lãi suất đang cao hơn tốc độ tăng giá. Đây là phép trừ nhìn lại, không phải lãi suất thực theo kỳ vọng lạm phát.",
      description_en: "The month's average federal funds rate minus that month's year-on-year inflation. A positive figure means rates are above the pace of price rises. This is a backward-looking subtraction, not a real rate based on expected inflation.",
      unit: "%", decimals: 1, frequency: "monthly", transform: "none",
      source: { name: "Lucas Sport", terms_url: rate.indicator.source.terms_url, attribution: null },
    },
    points: realRate(rate.points, inflation.points),
    fetched_at: [rate.fetched_at, inflation.fetched_at].sort().at(-1) ?? "",
    mode: rate.mode,
    derived: { sources: [rate.indicator.source, inflation.indicator.source] },
  }];
}

export const getIndicators = cache(async (): Promise<IndicatorData[]> => {
  const file = process.env.INDICATOR_SNAPSHOT;
  const mode = db ? "live" : file ? "snapshot" : "sample";
  const raw = db ? await fromDb(db) : file ? (JSON.parse(await readFile(/* turbopackIgnore: true */ file, "utf8")) as Raw[]) : sample();
  const direct = raw.map((x) => ({ ...x, mode, points: x.indicator.transform === "yoy" ? yearOnYear(x.points) : x.points }) as IndicatorData);
  return [...direct, ...derivedIndicators(direct)].filter((x) => x.points.length >= 2);
});
