import type { Locale } from "./i18n.ts";

/**
 * Lịch công bố số liệu, chép tay từ trang chính thức của nguồn. Không đoán ngày: hết danh sách thì mục này tự ẩn.
 * CPI Mỹ: https://www.bls.gov/schedule/news_release/cpi.htm (đọc ngày 22/12/2026). BLS có thể dời lịch; trang ghi rõ điều đó.
 */
export type Release = { indicator: string; reference: string; date: string; time: string; zone: string };

const CPI_SOURCE = "https://www.bls.gov/schedule/news_release/cpi.htm";
const cpi = (reference: string, date: string): Release => ({ indicator: "us-inflation", reference, date, time: "08:30", zone: "America/New_York" });
export const RELEASES: Release[] = [
  cpi("2026-12", "2027-01-13"), cpi("2027-01", "2027-02-11"), cpi("2027-02", "2027-03-10"), cpi("2027-03", "2027-04-13"),
  cpi("2027-04", "2027-05-12"), cpi("2027-05", "2027-06-10"), cpi("2027-06", "2027-07-14"), cpi("2027-07", "2027-08-11"),
  cpi("2027-08", "2027-09-14"), cpi("2027-09", "2027-10-14"), cpi("2027-10", "2027-11-10"), cpi("2027-11", "2027-12-10"),
];
export const RELEASE_SOURCES: Record<string, { name: string; url: string }> = { "us-inflation": { name: "U.S. Bureau of Labor Statistics", url: CPI_SOURCE } };
/** Chỉ số đổi cùng lúc với chỉ số nào: số tự tính từ nó, hoặc số nằm trong cùng bản công bố. */
const FOLLOWS: Record<string, string> = { "us-real-interest-rate": "us-inflation", "us-core-inflation": "us-inflation" };

/** Giờ địa phương của nơi công bố → thời điểm UTC. Thử các độ lệch có thể có rồi giữ cái cho đúng giờ địa phương. */
export function releaseInstant(r: Release): string {
  const [h, m] = r.time.split(":").map(Number) as [number, number];
  const [y, mo, d] = r.date.split("-").map(Number) as [number, number, number];
  const shown = new Intl.DateTimeFormat("en-GB", { timeZone: r.zone, hour: "2-digit", minute: "2-digit", day: "2-digit", hourCycle: "h23" });
  for (let offset = -12; offset <= 14; offset++) {
    const t = new Date(Date.UTC(y, mo - 1, d, h - offset, m));
    const parts = Object.fromEntries(shown.formatToParts(t).map((p) => [p.type, p.value]));
    if (Number(parts.hour) === h && Number(parts.minute) === m && Number(parts.day) === d) return t.toISOString();
  }
  throw new Error(`Không đổi được giờ công bố ${r.date} ${r.time} ${r.zone}`);
}

export type Upcoming = Release & { at: string; source: { name: string; url: string } };
/** Các lần công bố sắp tới của một chỉ số (theo `slug_en`), gần nhất trước. */
export function upcomingReleases(slugEn: string, now: Date, count = 2): Upcoming[] {
  const key = FOLLOWS[slugEn] ?? slugEn;
  return RELEASES.filter((r) => r.indicator === key).map((r) => ({ ...r, at: releaseInstant(r), source: RELEASE_SOURCES[r.indicator]! }))
    .filter((r) => Date.parse(r.at) > now.getTime()).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, count);
}

const TEXT = {
  vi: {
    title: "Lần công bố tới",
    line: (month: string) => `Số liệu ${month}`,
    note: (name: string) => `Theo lịch của ${name}; nguồn có thể dời ngày.`,
    schedule: "Lịch chính thức",
    derived: "Chỉ số này đổi khi số lạm phát mới được công bố.",
  },
  en: {
    title: "Next release",
    line: (month: string) => `Figures for ${month}`,
    note: (name: string) => `According to the ${name} schedule; the source may change the date.`,
    schedule: "Official schedule",
    derived: "This figure changes when new inflation data is released.",
  },
};
export const releaseText = (locale: Locale) => TEXT[locale];
export const isFollower = (slugEn: string) => slugEn in FOLLOWS;
