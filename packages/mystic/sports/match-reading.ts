import { birthSign, branchRelation, daySign, type BranchRelation, type DaySign } from "../fallback/can-chi.ts";
import type { SolarDate } from "../fallback/numerology.ts";
import { ageOn } from "./day-reading.ts";

export type SquadMember = { slug: string; name: string; born: SolarDate };
type Named = { slug: string; name: string };
export type TeamReading = { counted: number; harmony: Named[]; clash: Named[]; score: number };
export type Shares = { home: number; draw: number; away: number };
export type MatchReading = { date: SolarDate; day: DaySign; home: TeamReading; away: TeamReading; lean: number; p_home: number; p_draw: number; p_away: number };
/** Phần lưu kèm bài đọc đã khoá. `base` là mốc tần suất dùng lúc khoá, cũng là mốc để chấm. */
export type MysticReasons = Omit<MatchReading, "p_home" | "p_draw" | "p_away"> & { zone: string; base: Shares };

const HARMONY: BranchRelation[] = ["tam_hop", "luc_hop"];
const CLASH: BranchRelation[] = ["xung", "hai"];
/** Hệ số đổi độ nghiêng ra xác suất. Sports Finance Radar tự đặt trước khi chấm trận nào, không ước lượng từ kết quả; để nhỏ cho bài đọc chỉ nghiêng nhẹ. */
export const LEAN_WEIGHT = 0.5;

/** Ngày dương lịch tại nơi đá, vì can chi của ngày tính theo nơi sự việc diễn ra. */
export function localDate(iso: string, zone: string): SolarDate {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(iso)).split("-").map(Number);
  return { year: year!, month: month!, day: day! };
}

function teamReading(date: SolarDate, day: DaySign, squad: SquadMember[]): TeamReading {
  // Người chưa đủ 18 tuổi không được đưa vào lớp huyền học.
  const adults = squad.filter((p) => ageOn(p.born, date) >= 18);
  const named = (kinds: BranchRelation[]) =>
    adults.filter((p) => kinds.includes(branchRelation(birthSign(p.born).branch_index, day.branch_index))).map(({ slug, name }) => ({ slug, name }));
  const harmony = named(HARMONY);
  const clash = named(CLASH);
  return { counted: adults.length, harmony, clash, score: adults.length === 0 ? 0 : (harmony.length - clash.length) / adults.length };
}

/**
 * Bài đọc ngày của một trận theo tập quán "ngày hợp tuổi, ngày xung tuổi": mỗi đội được tính phần cầu thủ hợp ngày trừ phần xung ngày.
 * Độ nghiêng đổi ra xác suất bằng cách đẩy mốc tần suất `base` về phía đội có điểm cao hơn; hai đội bằng điểm thì giữ nguyên mốc.
 * Đây là quy ước để chấm công khai, không phải bằng chứng rằng huyền học đoán được kết quả.
 */
export function matchReading(date: SolarDate, home: SquadMember[], away: SquadMember[], base: Shares): MatchReading {
  const day = daySign(date);
  const h = teamReading(date, day, home);
  const a = teamReading(date, day, away);
  const lean = h.score - a.score;
  const weights = [base.home * Math.exp(LEAN_WEIGHT * lean), base.draw, base.away * Math.exp(-LEAN_WEIGHT * lean)];
  const total = weights[0]! + weights[1]! + weights[2]!;
  return { date, day, home: h, away: a, lean, p_home: weights[0]! / total, p_draw: weights[1]! / total, p_away: weights[2]! / total };
}
