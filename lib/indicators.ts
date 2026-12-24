import "server-only";
import { readFile } from "node:fs/promises";
import { cache } from "react";
import { db } from "./db";
import { buildIndicators, fromDb, type IndicatorData, type Raw } from "./indicator-load";

export type { IndicatorData } from "./indicator-load";

/** sample: số bịa có nhãn; snapshot: số thật chụp một lần để xem thử; live: từ cơ sở dữ liệu. */
/** `derived` = chỉ số Sports Finance Radar tự tính từ các chuỗi khác; khi đó `sources` liệt kê các nguồn gốc. */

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

export const getIndicators = cache(async (): Promise<IndicatorData[]> => {
  const file = process.env.INDICATOR_SNAPSHOT;
  const mode = db ? "live" : file ? "snapshot" : "sample";
  const raw = db ? await fromDb(db) : file ? (JSON.parse(await readFile(/* turbopackIgnore: true */ file, "utf8")) as Raw[]) : sample();
  return buildIndicators(raw, mode);
});
