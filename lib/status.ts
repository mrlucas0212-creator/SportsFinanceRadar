/** Tình trạng dữ liệu của trang, công bố ở /status.json và được việc "Kiểm trang thật" đọc. Hàm thuần. */
export type Status = {
  /** Lúc trang được dựng. Trang dựng lại sau mỗi lượt nạp, nên con số này cũ nghĩa là việc nạp hoặc việc triển khai đã dừng. */
  built_at: string;
  football: { league: string; matches: number; finished: number; last_result_at: string | null; next_kickoff_at: string | null; /** Trận đã chốt giờ, quá giờ bóng lăn hơn 6 tiếng mà chưa có kết quả. */ overdue: number; /** Trận đã chốt giờ, đá trong 48 giờ tới mà Radar AI chưa khoá dự đoán. Chỉ có ở giải Radar AI chạy. */ unlocked?: number; /** Lúc tính dự báo cả mùa gần nhất. Chỉ có ở giải có dự báo cả mùa. */ forecast_as_of?: string }[];
  /** Độ khớp của mô hình trận trong sáu tuần gần nhất: gộp mọi giải và từng giải. Trang dựng trước khi có mục này thì không có. */
  model?: { all: ModelHealth; leagues: (ModelHealth & { league: string })[] };
  /** Kết quả kiểm chất lượng dữ liệu trận, theo giải; giải không có gì thì không có trong danh sách. Trang dựng trước khi có mục này thì không có. */
  checks?: { league: string; found: CheckSummary[] }[];
  finance: { slug: string; frequency: "daily" | "monthly" | "yearly"; latest_period: string | null; fetched_at: string; mode: string }[];
  /** Câu hỏi tài chính đang mở của từng chỉ số; `closes_on` rỗng nghĩa là không có câu nào mở. Trang dựng trước khi có mục này thì không có. */
  questions?: { slug: string; closes_on: string | null; period: string | null; /** Câu khoá một lần, không cập nhật theo số mới nên không có `period`. */ locked_once?: boolean }[];
};

import type { CheckSummary } from "./data-checks.ts";

export type ModelHealth = { window_days: number; count: number; brier: number; baseline: number; z: number; state: "ok" | "watch" | "few" };

/**
 * Điều cần người xem nhưng không phải trang hỏng: mô hình kém mốc trong những tuần gần đây.
 * Từng giải dùng ngưỡng cao hơn (2,33) vì xét năm giải cùng lúc thì dễ có một giải báo nhầm.
 */
export function watch(status: Status): string[] {
  const m = status.model;
  const data = (status.checks ?? []).flatMap((c) => c.found.filter((f) => f.severity === "warn").map((f) => `${c.league}: dữ liệu trận bất thường (${f.check}, ${f.count} chỗ${f.match_ids.length ? `; trận ${f.match_ids.join(", ")}` : ""}): ${f.detail}.`));
  if (!m) return data;
  const line = (name: string, h: ModelHealth) => `Radar AI kém mốc ở ${name} trong ${h.window_days} ngày gần nhất: Brier ${h.brier} so với ${h.baseline} trên ${h.count} trận (lệch ${h.z} lần sai số chuẩn).`;
  return [...data, ...(m.all.state === "watch" ? [line("mọi giải", m.all)] : []), ...m.leagues.filter((l) => l.state !== "few" && l.z > 2.33).map((l) => line(l.league, l))];
}

const HOUR = 3_600_000;
type MatchLike = { kickoff_at: string; kickoff_confirmed: boolean; status: string };

/** Dự đoán khoá từ 96 giờ trước giờ bóng lăn, nên trận đã chốt giờ còn dưới 48 giờ mà chưa có bản khoá nghĩa là việc khoá đang hỏng. */
export const LOCK_DUE_HOURS = 48;
/** Từ giờ bóng lăn của trận đã xong gần nhất: hai tiếng trận đấu cộng ba lượt nạp cách nhau ba tiếng. */
export const FORECAST_DUE_HOURS = 12;
export const lockDue = <M extends MatchLike>(matches: readonly M[], now: Date): M[] =>
  matches.filter((m) => m.status === "scheduled" && m.kickoff_confirmed && Date.parse(m.kickoff_at) > now.getTime() && Date.parse(m.kickoff_at) - now.getTime() <= LOCK_DUE_HOURS * HOUR);

export function footballStatus(league: string, matches: readonly MatchLike[], now: Date): Status["football"][number] {
  const finished = matches.filter((m) => m.status === "finished");
  const scheduled = matches.filter((m) => m.status === "scheduled");
  const upcoming = scheduled.filter((m) => new Date(m.kickoff_at) > now);
  const max = (list: readonly MatchLike[]) => (list.length ? list.map((m) => m.kickoff_at).sort().at(-1)! : null);
  const min = (list: readonly MatchLike[]) => (list.length ? list.map((m) => m.kickoff_at).sort()[0]! : null);
  return {
    league, matches: matches.length, finished: finished.length, last_result_at: max(finished), next_kickoff_at: min(upcoming),
    overdue: scheduled.filter((m) => m.kickoff_confirmed && now.getTime() - new Date(m.kickoff_at).getTime() > 6 * HOUR).length,
  };
}

/** Số ngày tối đa từ kỳ mới nhất tới hôm nay trước khi coi chuỗi số là cũ. Số tháng và số năm công bố trễ nên hạn rộng. */
const MAX_AGE_DAYS = { daily: 10, monthly: 100, yearly: 800 } as const;
const periodDate = (period: string) => new Date(/^\d{4}$/.test(period) ? `${period}-12-31` : /^\d{4}-\d{2}$/.test(period) ? `${period}-28` : period);

/** Danh sách vấn đề; rỗng là ổn. `maxBuildAgeHours`: trang dựng lại mỗi 3 giờ, cho phép lỡ hai lượt. */
export function judge(status: Status, now: Date, maxBuildAgeHours = 9): string[] {
  const problems: string[] = [];
  const age = (now.getTime() - new Date(status.built_at).getTime()) / HOUR;
  if (!(age >= 0 && age <= maxBuildAgeHours)) problems.push(`Trang dựng lần cuối cách đây ${age.toFixed(1)} giờ (hạn ${maxBuildAgeHours} giờ): việc nạp hoặc việc triển khai có thể đã dừng.`);
  if (status.football.length === 0) problems.push("Không có giải bóng đá nào trong tình trạng dữ liệu.");
  for (const f of status.football) {
    if (f.matches === 0) problems.push(`${f.league}: không có trận nào.`);
    if (f.overdue > 0) problems.push(`${f.league}: ${f.overdue} trận đã quá giờ bóng lăn hơn 6 tiếng mà chưa có kết quả.`);
    // Dự báo cả mùa tính lại sau mỗi lượt nạp. Trận gần nhất đã xong hơn nửa ngày mà dự báo vẫn có từ trước trận đó thì việc tính đã dừng.
    if (f.forecast_as_of && f.last_result_at && Date.parse(f.forecast_as_of) < Date.parse(f.last_result_at) && now.getTime() - Date.parse(f.last_result_at) > FORECAST_DUE_HOURS * HOUR)
      problems.push(`${f.league}: dự báo cả mùa tính lần cuối ${f.forecast_as_of.slice(0, 16)}Z, trước trận đã xong gần nhất (${f.last_result_at.slice(0, 16)}Z). Việc tính lại sau lượt nạp có thể đã dừng.`);
    if ((f.unlocked ?? 0) > 0) problems.push(`${f.league}: ${f.unlocked} trận đá trong ${LOCK_DUE_HOURS} giờ tới mà Radar AI chưa khoá dự đoán. Qua giờ bóng lăn là mất hẳn, không khoá bù được.`);
  }
  for (const c of status.checks ?? []) for (const f of c.found) if (f.severity === "error") problems.push(`${c.league}: dữ liệu trận sai (${f.check}, ${f.count} chỗ; trận ${f.match_ids.join(", ")}): ${f.detail}.`);
  if (status.finance.length === 0) problems.push("Không có chuỗi số tài chính nào trong tình trạng dữ liệu.");
  for (const s of status.finance) {
    if (s.mode !== "live") problems.push(`${s.slug}: đang hiện số ${s.mode === "sample" ? "mẫu" : "chụp sẵn"}, không phải số từ cơ sở dữ liệu.`);
    if (!s.latest_period) { problems.push(`${s.slug}: không có kỳ nào.`); continue; }
    const days = (now.getTime() - periodDate(s.latest_period).getTime()) / (24 * HOUR);
    if (days > MAX_AGE_DAYS[s.frequency]) problems.push(`${s.slug}: kỳ mới nhất ${s.latest_period} đã cũ ${Math.round(days)} ngày (hạn ${MAX_AGE_DAYS[s.frequency]} ngày).`);
  }
  const late = (day: string) => Math.floor((now.getTime() - Date.parse(day)) / (24 * HOUR));
  for (const q of status.questions ?? []) {
    if (!q.closes_on || (!q.period && !q.locked_once)) problems.push(`Câu hỏi ${q.slug}: không có câu nào đang mở, việc nạp số tài chính chưa mở câu mới.`);
    // Nguồn công bố cùng ngày chốt; kỳ nghỉ dài nhất của ECB là bốn ngày.
    else if (late(q.closes_on) > 5) problems.push(`Câu hỏi ${q.slug}: đã quá ngày chốt ${q.closes_on} ${late(q.closes_on)} ngày mà chưa chấm.`);
    else if (q.period && late(q.period) > MAX_AGE_DAYS.daily) problems.push(`Câu hỏi ${q.slug}: xác suất vẫn theo số ngày ${q.period}, đã ${late(q.period)} ngày.`);
  }
  return problems;
}
