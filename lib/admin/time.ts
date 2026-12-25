/** Ô `datetime-local` không mang múi giờ. Ban biên tập luôn gõ giờ Việt Nam (UTC+7, không đổi giờ mùa hè), dù máy họ đặt múi giờ nào. */
const VN = 7 * 3_600_000;
export const toVnInput = (ms: number): string => new Date(ms + VN).toISOString().slice(0, 16);
/** Rỗng hoặc sai dạng thì trả null. */
export function fromVnInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}:00Z`) - VN;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}
/** "22:00, 26/12" theo giờ Việt Nam: đúng dạng bộ kiểm đọc được trong bảng dữ kiện. */
export function vnMoment(iso: string): string {
  const d = new Date(Date.parse(iso) + VN);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}, ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}
export const vnDay = (iso: string): string => vnMoment(iso).split(", ")[1]!;
