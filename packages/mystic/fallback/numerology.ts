/** Ngày dương lịch. */
export type SolarDate = { year: number; month: number; day: number };

export function assertSolarDate({ year, month, day }: SolarDate): void {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (!(year >= 1900 && year <= 2100) || d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    throw new Error("Ngày không hợp lệ hoặc nằm ngoài khoảng 1900–2100");
  }
}

const digitSum = (n: number) => [...String(n)].reduce((sum, c) => sum + Number(c), 0);
const isMaster = (n: number) => n === 11 || n === 22 || n === 33;

function reduce(n: number, keepMaster: boolean): number {
  while (n > 9 && !(keepMaster && isMaster(n))) n = digitSum(n);
  return n;
}

/**
 * Số chủ đạo, giữ 11, 22, 33. Hai cách cộng có khi ra hai số, nên trả cả hai để trang hiển thị nói rõ:
 * - `by_part`: rút gọn riêng ngày, tháng, năm rồi cộng (mặc định)
 * - `all_digits`: cộng một lượt mọi chữ số
 */
export function lifePath(date: SolarDate): { by_part: number; all_digits: number } {
  assertSolarDate(date);
  const parts = [date.day, date.month, date.year];
  return {
    by_part: reduce(parts.reduce((sum, n) => sum + reduce(n, true), 0), true),
    all_digits: reduce(parts.reduce((sum, n) => sum + digitSum(n), 0), true),
  };
}

/** Năm cá nhân 1–9 của một ngày sinh trong năm dương lịch `year`. */
export function personalYear(birth: SolarDate, year: number): number {
  assertSolarDate(birth);
  assertSolarDate({ year, month: 1, day: 1 });
  return reduce(digitSum(birth.day) + digitSum(birth.month) + digitSum(year), false);
}

/** Ngày cá nhân 1–9: năm cá nhân cộng tháng và ngày đang xét. */
export function personalDay(birth: SolarDate, on: SolarDate): number {
  assertSolarDate(on);
  return reduce(personalYear(birth, on.year) + digitSum(on.month) + digitSum(on.day), false);
}
