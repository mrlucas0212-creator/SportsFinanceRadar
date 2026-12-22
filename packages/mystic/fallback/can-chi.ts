import { assertSolarDate, type SolarDate } from "./numerology.ts";

export const STEMS = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"] as const;
export const BRANCHES = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"] as const;
export type Element = "Kim" | "Mộc" | "Thủy" | "Hỏa" | "Thổ";

/** 30 nạp âm, mỗi mục dùng cho hai năm liền nhau, bắt đầu từ Giáp Tý. Từ cuối là hành. */
const NAP_AM = [
  "Hải Trung Kim", "Lô Trung Hỏa", "Đại Lâm Mộc", "Lộ Bàng Thổ", "Kiếm Phong Kim", "Sơn Đầu Hỏa",
  "Giản Hạ Thủy", "Thành Đầu Thổ", "Bạch Lạp Kim", "Dương Liễu Mộc", "Tuyền Trung Thủy", "Ốc Thượng Thổ",
  "Tích Lịch Hỏa", "Tùng Bách Mộc", "Trường Lưu Thủy", "Sa Trung Kim", "Sơn Hạ Hỏa", "Bình Địa Mộc",
  "Bích Thượng Thổ", "Kim Bạch Kim", "Phú Đăng Hỏa", "Thiên Hà Thủy", "Đại Dịch Thổ", "Thoa Xuyến Kim",
  "Tang Đố Mộc", "Đại Khê Thủy", "Sa Trung Thổ", "Thiên Thượng Hỏa", "Thạch Lựu Mộc", "Đại Hải Thủy",
] as const;

export type YearSign = { lunar_year: number; stem: string; branch: string; branch_index: number; nap_am: string; element: Element };

export function yearSign(lunarYear: number): YearSign {
  if (!Number.isInteger(lunarYear) || lunarYear < 1899 || lunarYear > 2100) throw new Error("Năm nằm ngoài khoảng hỗ trợ");
  const cycle = (lunarYear - 4) % 60;
  const nap_am = NAP_AM[Math.floor(cycle / 2)]!;
  return {
    lunar_year: lunarYear,
    stem: STEMS[cycle % 10]!,
    branch: BRANCHES[cycle % 12]!,
    branch_index: cycle % 12,
    nap_am,
    element: nap_am.slice(nap_am.lastIndexOf(" ") + 1) as Element,
  };
}

export type BranchRelation = "same" | "tam_hop" | "luc_hop" | "xung" | "hai" | "none";

/** Quan hệ hai địa chi theo tập quán. Chỉ mô tả, không phải dự đoán và không chấm điểm. */
export function branchRelation(a: number, b: number): BranchRelation {
  const gap = (((a - b) % 12) + 12) % 12;
  const sum = (a + b) % 12;
  if (gap === 0) return "same";
  if (gap === 6) return "xung";
  if (gap === 4 || gap === 8) return "tam_hop";
  if (sum === 1) return "luc_hop";
  if (sum === 7) return "hai";
  return "none";
}

// Tết tính theo thuật toán âm lịch Việt Nam của Hồ Ngọc Đức (công thức thiên văn của Jean Meeus), múi giờ +7.
const TIME_ZONE = 7;
const RAD = Math.PI / 180;

/** Số ngày Julius (giờ địa phương) của lần sóc thứ k tính từ 1/1/1900. */
function newMoonDay(k: number): number {
  const t = k / 1236.85;
  const t2 = t * t;
  const t3 = t2 * t;
  const mean = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3
    + 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * RAD);
  const m = (359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3) * RAD;
  const mp = (306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3) * RAD;
  const f = (21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3) * RAD;
  const c = (0.1734 - 0.000393 * t) * Math.sin(m) + 0.0021 * Math.sin(2 * m) - 0.4068 * Math.sin(mp) + 0.0161 * Math.sin(2 * mp)
    - 0.0004 * Math.sin(3 * mp) + 0.0104 * Math.sin(2 * f) - 0.0051 * Math.sin(m + mp) - 0.0074 * Math.sin(m - mp)
    + 0.0004 * Math.sin(2 * f + m) - 0.0004 * Math.sin(2 * f - m) - 0.0006 * Math.sin(2 * f + mp)
    + 0.001 * Math.sin(2 * f - mp) + 0.0005 * Math.sin(2 * mp + m);
  const deltaT = -0.000278 + 0.000265 * t + 0.000262 * t2;
  return Math.floor(mean + c - deltaT + 0.5 + TIME_ZONE / 24);
}

/** Cung hoàng đạo thứ mấy (0–11) của mặt trời lúc 0 giờ địa phương; 9 là từ đông chí. */
function sunSector(julianDay: number): number {
  const t = (julianDay - 0.5 - TIME_ZONE / 24 - 2451545) / 36525;
  const m = (357.5291 + 35999.0503 * t - 0.0001559 * t * t - 0.00000048 * t * t * t) * RAD;
  const l = 280.46645 + 36000.76983 * t + 0.0003032 * t * t + (1.9146 - 0.004817 * t - 0.000014 * t * t) * Math.sin(m)
    + (0.019993 - 0.000101 * t) * Math.sin(2 * m) + 0.00029 * Math.sin(3 * m);
  return Math.floor((((l % 360) + 360) % 360) / 30);
}

const toJulianDay = (d: SolarDate) => Date.UTC(d.year, d.month - 1, d.day) / 86_400_000 + 2440588;

/** Lần sóc mở đầu tháng 11 âm (tháng chứa đông chí) của năm dương lịch. */
function month11(year: number): number {
  const k = Math.floor((toJulianDay({ year, month: 12, day: 31 }) - 2415021) / 29.530588853);
  return sunSector(newMoonDay(k)) >= 9 ? k - 1 : k;
}

/** Ngày mùng 1 Tết (dương lịch) của năm âm lịch `year`, theo giờ Việt Nam hiện nay (+7). */
export function lunarNewYear(year: number): SolarDate {
  if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new Error("Năm nằm ngoài khoảng 1900–2100");
  const start = month11(year - 1);
  let k = start + 2;
  // Năm có 13 tháng: tháng đầu tiên không chứa trung khí là tháng nhuận. Nhuận 11 hoặc Chạp đẩy Tết lùi một tháng.
  if (month11(year) - start === 13) {
    for (const leap of [start + 1, start + 2]) {
      if (sunSector(newMoonDay(leap)) === sunSector(newMoonDay(leap + 1))) {
        k += 1;
        break;
      }
    }
  }
  const d = new Date((newMoonDay(k) - 2440588) * 86_400_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export type DaySign = { stem: string; branch: string; branch_index: number };

/** Can chi của một ngày dương lịch. Chu kỳ 60 ngày chạy liên tục, không phụ thuộc múi giờ hay tháng âm. */
export function daySign(date: SolarDate): DaySign {
  assertSolarDate(date);
  const day = toJulianDay(date);
  const branch_index = (day + 1) % 12;
  return { stem: STEMS[(day + 9) % 10]!, branch: BRANCHES[branch_index]!, branch_index };
}

/** Can chi năm sinh từ ngày dương lịch. Sinh trước Tết thì thuộc năm âm lịch trước. */
export function birthSign(date: SolarDate): YearSign {
  assertSolarDate(date);
  return yearSign(toJulianDay(date) < toJulianDay(lunarNewYear(date.year)) ? date.year - 1 : date.year);
}
