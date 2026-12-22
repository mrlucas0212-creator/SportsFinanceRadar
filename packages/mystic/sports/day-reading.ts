import { birthSign, branchRelation, daySign, type BranchRelation, type DaySign } from "../fallback/can-chi.ts";
import { personalDay, type SolarDate } from "../fallback/numerology.ts";

export type DayReading = { date: SolarDate; day: DaySign; relation: BranchRelation; personal_day: number };

/**
 * Quan hệ giữa chi của từng ngày và chi năm sinh, theo tập quán "ngày hợp tuổi, ngày xung tuổi".
 * Chỉ mô tả lịch; không nói gì về phong độ hay kết quả thi đấu.
 */
export function dayReadings(birth: SolarDate, from: SolarDate, days: number): DayReading[] {
  const mine = birthSign(birth).branch_index;
  const start = Date.UTC(from.year, from.month - 1, from.day);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(start + i * 86_400_000);
    const date = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    const day = daySign(date);
    return { date, day, relation: branchRelation(mine, day.branch_index), personal_day: personalDay(birth, date) };
  });
}

/** Tuổi tròn năm vào ngày `on`. */
export function ageOn(birth: SolarDate, on: SolarDate): number {
  const hadBirthday = on.month > birth.month || (on.month === birth.month && on.day >= birth.day);
  return on.year - birth.year - (hadBirthday ? 0 : 1);
}

/** Ngày hôm nay theo giờ Việt Nam, để trang VI và EN cùng một "hôm nay". */
export function vietnamToday(now = new Date()): SolarDate {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now).split("-").map(Number);
  return { year: year!, month: month!, day: day! };
}
