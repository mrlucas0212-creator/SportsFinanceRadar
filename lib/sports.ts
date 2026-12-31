import type { Locale } from "./i18n.ts";

/** Chín môn của phần đa môn. `key` trùng `sport_leagues.sport`. Màu: [nền tối, nền sáng], dùng cho hình vẽ sân và đồ hoạ; chữ vẫn dùng màu chữ của trang. */
export const SPORTS = [
  { key: "football", slug: { vi: "bong-da", en: "football" }, name: { vi: "Bóng đá", en: "Football" }, hue: ["#5ee08a", "#0b6e3f"] },
  { key: "basketball", slug: { vi: "bong-ro", en: "basketball" }, name: { vi: "Bóng rổ", en: "Basketball" }, hue: ["#ff9d4d", "#b04a00"] },
  { key: "volleyball", slug: { vi: "bong-chuyen", en: "volleyball" }, name: { vi: "Bóng chuyền", en: "Volleyball" }, hue: ["#ffd84d", "#8a6400"] },
  { key: "ice-hockey", slug: { vi: "khuc-con-cau", en: "ice-hockey" }, name: { vi: "Khúc côn cầu", en: "Ice hockey" }, hue: ["#7fd4ff", "#0a5f94"] },
  { key: "american-football", slug: { vi: "bong-bau-duc-my", en: "american-football" }, name: { vi: "Bóng bầu dục Mỹ", en: "American football" }, hue: ["#ff8f7a", "#a8321c"] },
  { key: "baseball", slug: { vi: "bong-chay", en: "baseball" }, name: { vi: "Bóng chày", en: "Baseball" }, hue: ["#ff9db8", "#a8234f"] },
  { key: "handball", slug: { vi: "bong-nem", en: "handball" }, name: { vi: "Bóng ném", en: "Handball" }, hue: ["#c5a3ff", "#6a35b8"] },
  { key: "rugby", slug: { vi: "rugby", en: "rugby" }, name: { vi: "Rugby", en: "Rugby" }, hue: ["#4fe3c4", "#0a6b5a"] },
  { key: "cricket", slug: { vi: "cricket", en: "cricket" }, name: { vi: "Cricket", en: "Cricket" }, hue: ["#b9e769", "#4c6b00"] },
] as const satisfies readonly { key: string; slug: Record<Locale, string>; name: Record<Locale, string>; hue: readonly [string, string] }[];
export type SportKey = (typeof SPORTS)[number]["key"];
export const sportInfo = (key: string) => SPORTS.find((s) => s.key === key);
export const sportBySlug = (locale: Locale, slug: string) => SPORTS.find((s) => s.slug[locale] === slug);
export const SPORTS_ROOT = { vi: "/vi/the-thao", en: "/en/sports" } as const satisfies Record<Locale, string>;
export const sportPath = (locale: Locale, sport?: SportKey, league?: string) => `${SPORTS_ROOT[locale]}${sport ? `/${sportInfo(sport)!.slug[locale]}` : ""}${league ? `/${league}` : ""}`;

/** Trận gọn để gửi xuống trình duyệt. `h`, `a`: [tên, viết tắt]. `q`: xác suất đã khoá [nhà, hoà, khách]. */
export type Game = {
  id: number; l: string; at: string; st: "scheduled" | "live" | "finished" | "postponed" | "cancelled";
  h: [string, string | null]; a: [string, string | null]; s: [number, number] | null; p: [number, number][]; n: GameNote | null; r: string | null; q: [number, number, number] | null;
};
export type GameNote = { ot?: true; pen?: [number, number]; /** Cột cuối của `p` là loạt luân lưu. */ so?: true; cr?: [string | null, string | null]; ov?: [string | null, string | null]; win?: "home" | "away"; fmt?: string };
export type LeagueTag = { slug: string; sport: SportKey; name: string; href: string; region: string };
export const GAMES_TTL = 60;

/** Trận còn cần hỏi lại: từ lúc bắt đầu tới khi có kết quả, tối đa tám giờ. */
export const inWindow = (g: Pick<Game, "at" | "st">, now: number) => (g.st === "scheduled" || g.st === "live") && now >= Date.parse(g.at) - 5 * 60_000 && now < Date.parse(g.at) + 8 * 3_600_000;

/** Bên thắng: 0 nhà, 1 hoà, 2 khách. Luân lưu quyết định khi có. Cricket theo bên nguồn ghi là thắng, vì tỉ số lớn hơn chưa chắc thắng ở thể thức dài. */
export function winner(g: Pick<Game, "st" | "s" | "n">): 0 | 1 | 2 | null {
  if (g.st !== "finished" || !g.s) return null;
  if (g.n?.cr) return g.n.win ? (g.n.win === "home" ? 0 : 2) : 1;
  const [x, y] = g.n?.pen ?? g.s;
  return x > y ? 0 : x === y ? 1 : 2;
}

/** Radar AI đoán đúng không. Môn có hoà thì chấm theo tỉ số trận, không theo loạt luân lưu, giống cách chấm trong bảng điểm. */
export function hit(g: Pick<Game, "st" | "s" | "n" | "q">): boolean | null {
  const w = winner(g.q && g.q[1] > 0 && g.n?.pen ? { ...g, n: null } : g);
  return g.q && w !== null ? g.q.indexOf(Math.max(...g.q)) === w : null;
}

/** Chênh lệch cộng dồn sau từng hiệp. Bóng chuyền: mỗi séc tính lại từ đầu, nên cộng dồn số séc thắng. */
export function lead(sport: SportKey, periods: readonly (readonly [number, number])[]): number[] {
  let sum = 0;
  return periods.map(([h, a]) => (sum += sport === "volleyball" ? Math.sign(h - a) : h - a));
}

/** Tên cột của một hiệp. */
export function periodName(locale: Locale, sport: SportKey, i: number): string {
  const regular = { basketball: 4, "american-football": 4, "ice-hockey": 3, handball: 2, football: 2, rugby: 2, volleyball: 5, baseball: 99, cricket: 2 }[sport];
  if (i >= regular) return locale === "vi" ? "HP" : "OT";
  if (sport === "baseball") return String(i + 1);
  return `${sport === "volleyball" ? "S" : locale === "vi" ? "H" : sport === "ice-hockey" ? "P" : sport === "handball" || sport === "football" || sport === "rugby" ? "H" : "Q"}${i + 1}`;
}

/** Tên cột của cả trận: như `periodName`, riêng cột cuối là loạt luân lưu khi có cờ `so`. */
export const columnNames = (locale: Locale, sport: SportKey, g: Pick<Game, "p" | "n">): string[] => g.p.map((_, i) => (g.n?.so && i === g.p.length - 1 ? (locale === "vi" ? "LL" : "SO") : periodName(locale, sport, i)));

/** Chọn `max` trận gần lúc này nhất, giữ thứ tự thời gian: ngày đông trận thì kết quả cũ không đẩy mất trận sắp tới. */
export const nearest = <T extends Pick<Game, "at">>(games: readonly T[], now: number, max: number): T[] => {
  const keep = new Set([...games].sort((a, b) => Math.abs(Date.parse(a.at) - now) - Math.abs(Date.parse(b.at) - now)).slice(0, max));
  return games.filter((g) => keep.has(g));
};

/** Chữ viết tắt trên huy hiệu tự vẽ: viết tắt của nguồn, không có thì lấy chữ đầu. Không dùng huy hiệu thật của đội. */
export function mark([name, short]: readonly [string, string | null]): string {
  if (short && short.length <= 4) return short.toUpperCase();
  const words = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").replace(/\bWomen\b/g, "").split(/[^A-Za-z0-9]+/).filter((w) => w.length > 0 && !/^(fc|bc|sc|cf|the|de|of|and)$/i.test(w));
  return ((words.length >= 2 ? words.slice(0, 3).map((w) => w[0]).join("") : words[0]?.slice(0, 3)) ?? "?").toUpperCase();
}
/** Màu ổn định cho mỗi đội, chỉ để phân biệt bằng mắt; không phải màu áo thật. */
export function tint(name: string): number { let h = 7; for (const c of name) h = (h * 31 + c.codePointAt(0)!) % 360; return h; }

export type Row = { t: number; pos: number; p: number; w: number; d: number | null; l: number; f: number | null; a: number | null; pts: number | null; nrr?: number };
export type Standing = { name: string; own: boolean; rows: Row[] };

/** Năm trận gần nhất của mỗi đội, cũ trước mới sau: 1 thắng, 0 hoà, -1 thua. */
export function formOf(games: readonly { home: number; away: number; at: string; result: 0 | 1 | 2 | null }[]): Map<number, (1 | 0 | -1)[]> {
  const out = new Map<number, (1 | 0 | -1)[]>();
  for (const g of [...games].sort((x, y) => x.at.localeCompare(y.at))) if (g.result !== null) for (const [t, won] of [[g.home, 0], [g.away, 2]] as const) out.set(t, [...(out.get(t) ?? []), (g.result === 1 ? 0 : g.result === won ? 1 : -1) as 1 | 0 | -1].slice(-5));
  return out;
}

/** Trận đáng xem nhất trong danh sách sắp tới: hai đội ngang nhau và cùng mạnh. `power`: sức mạnh so với trung bình giải. */
export function pickSpotlight<T extends { q: [number, number, number] | null; strength: number }>(games: readonly T[]): T | null {
  const score = (g: T) => (g.q ? 1 - Math.abs(g.q[0] - g.q[2]) : 0) + Math.tanh(g.strength) * 0.6;
  return games.filter((g) => g.q).reduce<T | null>((best, g) => (!best || score(g) > score(best) ? g : best), null);
}
