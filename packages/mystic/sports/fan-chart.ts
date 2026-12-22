import { birthSign, branchRelation, type BranchRelation, type YearSign } from "../fallback/can-chi.ts";
import { lifePath, personalYear, type SolarDate } from "../fallback/numerology.ts";
import { parseDate as parse, type Athlete } from "./athletes.ts";

/** Điểm chung hoặc điểm lệch với một vận động viên. Chỉ là quan hệ theo tập quán, không phải điểm số. */
export type FanMatch = { athlete: Athlete; sign: YearSign; same_number: number | null; relation: BranchRelation };
export type FanChart = {
  number: number;
  /** Có giá trị khi cách cộng thứ hai ra số khác. */
  other_number: number | null;
  sign: YearSign;
  year: number;
  personal_year: number;
  in_step: FanMatch[];
  off_beat: FanMatch | null;
  /** Vận động viên người xem chọn để so, dù có điểm chung hay không. */
  focus: FanMatch | null;
};

const CLOSE: readonly BranchRelation[] = ["same", "tam_hop", "luc_hop"];
const APART: readonly BranchRelation[] = ["xung", "hai"];

/** Khoảng cách giữa hai ngày sinh nhật trong năm, dùng để chọn khi nhiều người có cùng số điểm chung. */
function birthdayGap(a: SolarDate, b: SolarDate): number {
  const at = (d: SolarDate) => Date.UTC(2000, d.month - 1, d.day) / 86_400_000;
  const gap = Math.abs(at(a) - at(b));
  return Math.min(gap, 366 - gap);
}

/** Tính trọn trong trình duyệt: ngày sinh không cần gửi đi đâu. */
export function fanChart(birth: SolarDate, year: number, athletes: readonly Athlete[], focusId?: string): FanChart {
  const { by_part, all_digits } = lifePath(birth);
  const sign = birthSign(birth);
  const all = athletes
    .map((athlete) => {
      const born = parse(athlete.born);
      const theirs = birthSign(born);
      const number = lifePath(born).by_part;
      return {
        match: { athlete, sign: theirs, same_number: number === by_part ? number : null, relation: branchRelation(sign.branch_index, theirs.branch_index) },
        gap: birthdayGap(birth, born),
      };
    })
    .sort((a, b) => a.gap - b.gap);
  const links = (m: FanMatch) => Number(m.same_number !== null) + Number(CLOSE.includes(m.relation));
  return {
    number: by_part,
    other_number: all_digits === by_part ? null : all_digits,
    sign,
    year,
    personal_year: personalYear(birth, year),
    in_step: all
      .map((x) => x.match)
      .filter((m) => links(m) > 0 && !APART.includes(m.relation))
      .sort((a, b) => links(b) - links(a))
      .slice(0, 3),
    focus: all.find((x) => x.match.athlete.wikidata === focusId)?.match ?? null,
    off_beat: all.map((x) => x.match).find((m) => APART.includes(m.relation) && m.same_number === null) ?? null,
  };
}

/** Từ tháng 11 người xem đã nghĩ tới năm sau. */
export const chartYear = (today: Date) => today.getFullYear() + (today.getMonth() >= 10 ? 1 : 0);
