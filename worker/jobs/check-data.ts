import { checkSeason, summarise, type CheckMatch, type Finding, type ScoredAt } from "../../lib/data-checks.ts";
import type { Competition } from "./ingest-football.ts";

export type CheckStore = {
  seasonId(source: string, seasonKey: string): Promise<number | null>;
  matches(seasonId: number): Promise<CheckMatch[]>;
  /** Tỉ số lúc chấm của các dự đoán đã chấm trong mùa. Kho chưa hỗ trợ thì không khai. */
  scoredAt?(seasonId: number): Promise<ScoredAt[]>;
  /** Ghi sổ vấn đề: mở dòng mới cho điều mới thấy, đóng dòng của điều không còn. null: chưa có migration 0041. */
  recordIssues?(seasonId: number, findings: Finding[]): Promise<{ opened: number; closed: number } | null>;
};

/**
 * Kiểm dữ liệu trận của mọi giải ngay sau lượt nạp, trước khi mô hình dùng tới.
 * Không chặn lượt chạy: điều sai được báo thành cảnh báo để người xem, vì dừng cả việc nạp vì một trận lạ thì hại hơn lợi.
 */
export async function checkData(deps: { store: CheckStore; source: string; competitions: readonly Competition[]; now?: () => number; log?: (line: string) => void }): Promise<{ warnings: string[] }> {
  const { store, source, competitions, now = Date.now, log = console.log } = deps;
  const warnings: string[] = [];
  let total = 0;
  for (const c of competitions) {
    try {
      const seasonId = await store.seasonId(source, c.key);
      if (seasonId === null) continue;
      const matches = await store.matches(seasonId);
      const findings = checkSeason(matches, new Date(now()), (await store.scoredAt?.(seasonId)) ?? [], { league: !c.shared_with });
      total += matches.length;
      for (const f of summarise(findings)) warnings.push(`Dữ liệu ${c.code}: ${f.severity === "error" ? "SAI" : "bất thường"} (${f.check}, ${f.count} chỗ${f.match_ids.length ? `; trận ${f.match_ids.join(", ")}` : ""}): ${f.detail}`);
      const book = await store.recordIssues?.(seasonId, findings);
      if (book && book.opened + book.closed > 0) log(`Sổ vấn đề dữ liệu ${c.code}: mở ${book.opened}, đóng ${book.closed}`);
    } catch (error) {
      warnings.push(`check-data ${c.code}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  log(`Kiểm dữ liệu: ${total} trận của ${competitions.length} giải, ${warnings.length} điều cần xem`);
  return { warnings };
}
