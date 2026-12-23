/** Kết quả của hàm `maintain_storage` trong cơ sở dữ liệu. */
export type StorageReport = { pruned_raw: number; pruned_jobs: number; database_bytes: number; tables: { name: string; bytes: number }[] };

/** Trần của gói Supabase miễn phí. Vượt trần thì dự án bị chuyển sang chỉ-đọc. */
export const FREE_LIMIT_BYTES = 500 * 1024 * 1024;
/** Báo sớm để còn thời gian xử lý, không đợi sát trần. */
export const WARN_SHARE = 0.7;

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Một dòng cho nhật ký, và lời cảnh báo khi dung lượng tới ngưỡng. */
export function describeStorage(r: StorageReport, limit = FREE_LIMIT_BYTES): { line: string; warning: string | null } {
  const share = r.database_bytes / limit;
  const top = r.tables.slice(0, 3).map((t) => `${t.name} ${mb(t.bytes)}`).join(", ");
  const pruned = r.pruned_raw + r.pruned_jobs > 0 ? `; đã dọn ${r.pruned_raw} bản thô, ${r.pruned_jobs} lượt chạy cũ` : "";
  const line = `Dung lượng: ${mb(r.database_bytes)} trên ${mb(limit)} (${Math.round(share * 100)}%); lớn nhất: ${top}${pruned}`;
  return { line, warning: share >= WARN_SHARE ? `storage: cơ sở dữ liệu đã dùng ${Math.round(share * 100)}% trần miễn phí (${mb(r.database_bytes)}); lớn nhất: ${top}` : null };
}
