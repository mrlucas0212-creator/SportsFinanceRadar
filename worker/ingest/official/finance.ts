import type { Json } from "../../../packages/engine/core/result.ts";

/** Một giá trị của một chỉ số tài chính, kinh tế. `period` là ngày đầu kỳ, dạng YYYY-MM-DD. */
export type Observation = { provider_key: string; period: string; value: number };

/** Nguồn chính thức, đọc không cần khoá. Khoá của `data_sources`. */
export type OfficialSource = "ecb" | "nyfed" | "bls" | "worldbank" | "ustreasury";

/** Nguồn trả mã lỗi HTTP. */
export class SourceHttpError extends Error {
  readonly status: number;
  constructor(source: string, status: number) {
    super(`Nguồn ${source} trả ${status}`);
    this.status = status;
  }
}

type UrlOptions = { since?: string; blsKey?: string };
type Reader = { url: (key: string, options: UrlOptions) => string; parse: (body: string, key: string) => Observation[]; /** Bỏ phần cũ của phản hồi trước khi đọc và lưu, cho nguồn luôn trả cả lịch sử. */ trim?: (body: string, since: string) => string };
type Obj = { [key: string]: Json };

const list = (v: Json | undefined): Obj[] => {
  if (!Array.isArray(v)) throw new Error("Dữ liệu không đúng dạng");
  return v as Obj[];
};
const make = (provider_key: string, period: string, value: number): Observation => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(period) || !Number.isFinite(value)) throw new Error(`Giá trị không hợp lệ: ${provider_key} ${period}`);
  return { provider_key, period, value };
};

/** "12/24/2026" → "2026-12-24". Dạng khác thì trả nguyên văn để `make` báo lỗi. */
const usDay = (text: string) => text.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$1-$2");

export const OFFICIAL_SOURCES: Record<OfficialSource, Reader> = {
  /** ECB. Khoá ví dụ: "D.USD.EUR.SP00.A" (1 EUR bằng bao nhiêu USD); khoá có dấu "/" thì tự kèm bộ dữ liệu, như "FM/..." là lãi suất. */
  ecb: {
    url: (key, { since }) => `https://data-api.ecb.europa.eu/service/data/${key.includes("/") ? key : `EXR/${key}`}?format=csvdata${since ? `&startPeriod=${since}` : ""}`,
    parse: (body, key) => {
      const [head, ...rows] = body.trim().split(/\r?\n/).map((r) => r.split(","));
      const at = head!.indexOf("TIME_PERIOD");
      const value = head!.indexOf("OBS_VALUE");
      if (at < 0 || value < 0) throw new Error("Tệp ECB thiếu cột");
      // Ngày nghỉ có dòng nhưng để trống giá trị.
      return rows.filter((r) => r[value] !== "" && r[value] !== "NaN").map((r) => make(key, r[at]!, Number(r[value])));
    },
  },
  /** Fed New York. Khoá: "effr" (lãi suất liên ngân hàng), "effr-target" (cận trên khung mục tiêu, nằm trong cùng phản hồi). */
  nyfed: {
    url: (key) => `https://markets.newyorkfed.org/api/rates/unsecured/${key.replace(/-target$/, "")}/last/300.json`,
    parse: (body, key) => list((JSON.parse(body) as Obj).refRates).map((r) => {
      const value = key.endsWith("-target") ? r.targetRateTo : r.percentRate;
      if (typeof value !== "number") throw new Error(`Fed New York thiếu số: ${key} ${String(r.effectiveDate)}`);
      return make(key, String(r.effectiveDate), value);
    }),
  },
  /** Kho bạc Mỹ: đường cong lợi suất hằng ngày từ 1990. Khoá là tên cột: "6 Mo", "2 Yr", "10 Yr". */
  ustreasury: {
    url: () => "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/all/all?type=daily_treasury_yield_curve&field_tdr_date_value=all&page&_format=csv",
    trim: (body, since) => {
      const [head, ...rows] = body.trim().split(/\r?\n/);
      return [head, ...rows.filter((r) => usDay(r.slice(0, r.indexOf(","))) >= since)].join("\n");
    },
    parse: (body, key) => {
      const [head, ...rows] = body.trim().split(/\r?\n/).map((r) => r.split(",").map((c) => c.replace(/^"|"$/g, "")));
      const at = head!.indexOf(key);
      if (head![0] !== "Date" || at < 0) throw new Error(`Tệp Kho bạc Mỹ thiếu cột ${key}`);
      // Ngày chưa bán kỳ hạn đó thì ô trống.
      return rows.filter((r) => r[at]).map((r) => make(key, usDay(r[0]!), Number(r[at])));
    },
  },
  /**
   * Cục Thống kê Lao động Mỹ. Khoá: "CUUR0000SA0" (chỉ số giá tiêu dùng). Không có khoá đăng ký (miễn phí) thì hạn mức
   * ngày rất thấp và hay hết sẵn ở máy dùng chung địa chỉ mạng, như GitHub Actions.
   */
  bls: {
    // Không nêu năm thì BLS trả ba năm gần nhất; cần xa hơn thì xin theo năm, mỗi lần tối đa hai mươi năm.
    url: (key, { blsKey, since }) => {
      if (!blsKey) return `https://api.bls.gov/publicAPI/v1/timeseries/data/${key}`;
      const from = since ? Number(since.slice(0, 4)) : null, now = new Date().getUTCFullYear();
      const years = from !== null && from < now - 2 ? `&startyear=${from}&endyear=${Math.min(from + 19, now)}` : "";
      return `https://api.bls.gov/publicAPI/v2/timeseries/data/${key}?registrationkey=${encodeURIComponent(blsKey)}${years}`;
    },
    parse: (body, key) => {
      const root = JSON.parse(body) as Obj;
      if (root.status !== "REQUEST_SUCCEEDED") throw new Error(`BLS từ chối: ${JSON.stringify(root.message)}`);
      const series = list((root.Results as Obj).series)[0];
      // M13 là trung bình năm; "-" là tháng không công bố.
      return list(series?.data)
        .filter((d) => /^M(0[1-9]|1[0-2])$/.test(String(d.period)) && d.value !== "-")
        .map((d) => make(key, `${String(d.year)}-${String(d.period).slice(1)}-01`, Number(d.value)));
    },
  },
  /** World Bank, theo năm. Khoá: "VN/FP.CPI.TOTL.ZG" (nước / chỉ số). */
  worldbank: {
    url: (key) => `https://api.worldbank.org/v2/country/${key.replace("/", "/indicator/")}?format=json&per_page=200`,
    parse: (body, key) => {
      const root = JSON.parse(body) as Json[];
      return list(root[1]).filter((d) => d.value !== null).map((d) => make(key, `${String(d.date)}-01-01`, Number(d.value)));
    },
  },
};

/** `since` (YYYY-MM-DD) chỉ có tác dụng với ECB; máy chủ của họ có lúc mất hơn 20 giây, nên lần chạy hằng ngày chỉ xin vài tuần gần nhất. */
export async function fetchOfficial(
  source: OfficialSource,
  key: string,
  { acquire, fetch: doFetch = fetch, ...options }: UrlOptions & { acquire: () => Promise<void>; fetch?: typeof fetch },
): Promise<{ url: string; raw: string; data: Observation[] }> {
  const reader = OFFICIAL_SOURCES[source];
  const url = reader.url(key, options);
  await acquire();
  const res = await doFetch(url, { signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new SourceHttpError(source, res.status);
  const body = await res.text();
  const raw = reader.trim && options.since ? reader.trim(body, options.since) : body;
  return { url, raw, data: reader.parse(raw, key).sort((a, b) => a.period.localeCompare(b.period)) };
}
