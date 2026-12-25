import { createHash } from "node:crypto";

/** Một dòng dự đoán như cơ sở dữ liệu trả về. */
export type LedgerRow = {
  id: number;
  match_id: number;
  match: string;
  source: string;
  model_version_id: number | null;
  p_home: number;
  p_draw: number | null;
  p_away: number;
  kickoff_at: string;
  locked_at: string;
  content_hash: string;
};

export const LEDGER_HEADER = "id,match,match_id,source,model_version_id,p_home,p_draw,p_away,kickoff_at,locked_at,content_hash";

/** Đưa mốc thời gian về đúng dạng cơ sở dữ liệu dùng khi băm: UTC, sáu chữ số phần giây. Không qua Date vì Date bỏ mất micro giây. */
export function stamp(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(?:Z|\+00(?::?00)?)$/.exec(iso);
  if (!m) throw new Error(`Mốc thời gian không ở UTC hoặc sai dạng: ${iso}`);
  return `${m[1]}T${m[2]}.${(m[3] ?? "").padEnd(6, "0")}Z`;
}

const p6 = (x: number) => x.toFixed(6);

/** Tính lại mã băm đúng như hàm `lock_prediction()` trong cơ sở dữ liệu. */
export function hashOf(r: LedgerRow): string {
  const parts = [r.match_id, r.source, r.model_version_id ?? "-", p6(r.p_home), r.p_draw === null ? "-" : p6(r.p_draw), p6(r.p_away), stamp(r.kickoff_at), stamp(r.locked_at)];
  return createHash("sha256").update(parts.join("|"), "utf8").digest("hex");
}

export function line(r: LedgerRow): string {
  return [r.id, r.match, r.match_id, r.source, r.model_version_id ?? "", p6(r.p_home), r.p_draw === null ? "" : p6(r.p_draw), p6(r.p_away), stamp(r.kickoff_at), stamp(r.locked_at), r.content_hash].join(",");
}

/**
 * Dựng sổ cái từ các dự đoán đã khoá. Dòng đã công bố (`previous`) giữ nguyên chỗ; dòng mới nối vào cuối theo thứ tự id.
 * Dừng với lỗi khi:
 * - một dòng có mã băm không khớp nội dung của nó (dữ liệu bị sửa sau khi khoá), hoặc
 * - một dòng đã công bố không còn khớp với cơ sở dữ liệu (bị đổi hay bị xoá).
 */
export function buildLedger(rows: LedgerRow[], previous: string | null): string {
  const byId = new Map<string, string>();
  for (const r of [...rows].sort((a, b) => a.id - b.id)) {
    if (hashOf(r) !== r.content_hash) throw new Error(`Dự đoán ${r.id}: mã băm không khớp nội dung`);
    byId.set(String(r.id), line(r));
  }
  const old = (previous ?? "").split("\n").filter((l) => l !== "").slice(1);
  for (const l of old) {
    const id = l.slice(0, l.indexOf(","));
    if (byId.get(id) !== l) throw new Error(`Sổ cái đã công bố lệch với cơ sở dữ liệu ở dự đoán ${id}`);
    byId.delete(id);
  }
  return [LEDGER_HEADER, ...old, ...byId.values()].join("\n") + "\n";
}

export const LEDGER_README = `# Sổ cái dự đoán · Prediction ledger

Tệp \`du-doan.csv\` ghi mọi dự đoán công khai Sports Finance Radar đã khoá trước giờ bóng lăn. Nhánh này chỉ được ghi thêm; lịch sử commit của GitHub cho biết mỗi dòng xuất hiện lúc nào.

\`du-doan.csv\` lists every public forecast Sports Finance Radar locked before kick-off. This branch is append-only; GitHub's commit history shows when each line first appeared.

## Tự kiểm · Verify it yourself

\`content_hash\` là SHA-256 của chuỗi sau, các phần nối bằng dấu \`|\` (ô trống thay bằng \`-\`):

\`content_hash\` is the SHA-256 of this string, joined with \`|\` (empty cells become \`-\`):

\`\`\`
match_id|source|model_version_id|p_home|p_draw|p_away|kickoff_at|locked_at
\`\`\`

\`\`\`bash
printf '%s' '123|mystic|-|0.412000|0.270000|0.318000|2026-12-26T12:30:00.000000Z|2026-12-24T13:24:05.123456Z' | sha256sum
\`\`\`

- \`source\`: \`model\` (mô hình số liệu · statistical model) hoặc \`mystic\` (bài đọc ngày · day reading).
- \`p_home\`, \`p_draw\`, \`p_away\`: xác suất chủ nhà thắng, hoà, khách thắng · probability of home win, draw, away win.
- Trận dời từ 24 giờ trở lên được khoá lại cho giờ mới: trận đó có hai dòng, dòng cũ không được chấm · A match moved by 24 hours or more is locked again for its new time: it has two lines, and the older one is not scored.
- Thời gian theo UTC · Times are UTC.

Không phải lời khuyên đặt cược · Not betting advice.
`;
