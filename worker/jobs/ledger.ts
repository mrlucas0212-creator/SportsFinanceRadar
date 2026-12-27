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
  return append(LEDGER_HEADER, byId, previous, "dự đoán");
}

/** Giữ nguyên mọi dòng đã công bố rồi nối dòng mới vào cuối; dòng cũ lệch với cơ sở dữ liệu thì dừng. */
function append(header: string, byId: Map<string, string>, previous: string | null, what: string): string {
  const old = (previous ?? "").split("\n").filter((l) => l !== "").slice(1);
  for (const l of old) {
    const id = l.slice(0, l.indexOf(","));
    if (byId.get(id) !== l) throw new Error(`Sổ cái đã công bố lệch với cơ sở dữ liệu ở ${what} ${id}`);
    byId.delete(id);
  }
  return [header, ...old, ...byId.values()].join("\n") + "\n";
}

/** Một xác suất của câu hỏi ngưỡng tài chính. */
export type ThresholdLedgerRow = { id: number; question: string; threshold: number; model_version_id: number; probability: number; baseline: number | null; data_period: string; recorded_at: string; closes_at: string };
export const THRESHOLD_HEADER = "id,question,level,model_version_id,p_above,p_baseline,data_period,recorded_at,closes_at";

/** Câu hỏi lạm phát: cùng các cột, nhưng xác suất là "từ mốc trở lên". */
export const INFLATION_HEADER = THRESHOLD_HEADER.replace("p_above", "p_at_least");

/** Sổ của câu hỏi tài chính. `p_baseline` chỉ có ở lần khoá đầu, cũng là lần đem chấm. Dòng ghi sau ngày chốt là lỗi. */
export function buildThresholdLedger(rows: ThresholdLedgerRow[], previous: string | null, header = THRESHOLD_HEADER): string {
  const byId = new Map<string, string>();
  for (const r of [...rows].sort((a, b) => a.id - b.id)) {
    const [recorded, closes] = [stamp(r.recorded_at), stamp(r.closes_at)];
    if (recorded >= closes) throw new Error(`Xác suất ${r.id}: ghi sau giờ chốt`);
    byId.set(String(r.id), [r.id, r.question, r.threshold, r.model_version_id, p6(r.probability), r.baseline === null ? "" : p6(r.baseline), r.data_period, recorded, closes].join(","));
  }
  return append(header, byId, previous, "xác suất");
}

/** Một xác suất của câu hỏi cuộc họp Fed: -1 giảm, 0 giữ, 1 tăng. */
export type FedLedgerRow = { id: number; question: string; move: -1 | 0 | 1; model_version_id: number; probability: number; baseline: number; recorded_at: string; closes_at: string };
export const FED_HEADER = "id,question,outcome,model_version_id,p,p_baseline,recorded_at,closes_at";
const MOVES = { "-1": "cut", "0": "hold", "1": "hike" } as const;

/** Sổ của câu hỏi cuộc họp Fed: mỗi câu ba dòng, khoá một lần. */
export function buildFedLedger(rows: FedLedgerRow[], previous: string | null): string {
  const byId = new Map<string, string>();
  for (const r of [...rows].sort((a, b) => a.id - b.id)) {
    const [recorded, closes] = [stamp(r.recorded_at), stamp(r.closes_at)];
    if (recorded >= closes) throw new Error(`Xác suất ${r.id}: ghi sau giờ chốt`);
    byId.set(String(r.id), [r.id, r.question, MOVES[`${r.move}`], r.model_version_id, p6(r.probability), p6(r.baseline), recorded, closes].join(","));
  }
  return append(FED_HEADER, byId, previous, "xác suất");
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

- \`source\`: \`model\` (Radar AI) hoặc \`mystic\` (bài đọc ngày · day reading).
- \`p_home\`, \`p_draw\`, \`p_away\`: xác suất chủ nhà thắng, hoà, khách thắng · probability of home win, draw, away win.
- Trận dời từ 24 giờ trở lên được khoá lại cho giờ mới: trận đó có hai dòng, dòng cũ không được chấm · A match moved by 24 hours or more is locked again for its new time: it has two lines, and the older one is not scored.
- Thời gian theo UTC · Times are UTC.

## Câu hỏi tài chính · Finance questions

Tệp \`cau-hoi-tai-chinh.csv\` ghi mọi xác suất của các câu hỏi như "EUR/USD ngày 29/01/2027 cao hơn mốc nào". \`cau-hoi-tai-chinh.csv\` lists every probability recorded for questions such as "Where will EUR/USD be on 29 January 2027?".

- \`p_above\`: xác suất cao hơn mốc \`level\` vào ngày chốt · probability of being above \`level\` on the closing day.
- \`p_baseline\`: con số của mốc so sánh. Chỉ lần khoá lúc mở câu hỏi mới có ô này, và chỉ lần đó được chấm · the baseline's number. Only the lock made when the question opened has it, and only that lock is scored.
- \`data_period\`: ngày của tỉ giá mới nhất lúc ghi · date of the latest rate when it was recorded.

Tệp \`cau-hoi-fed.csv\` ghi xác suất Fed giảm (\`cut\`), giữ (\`hold\`) hay tăng (\`hike\`) lãi suất ở từng cuộc họp định kỳ. Mỗi cuộc khoá một lần, \`p_baseline\` là mốc so sánh. \`cau-hoi-fed.csv\` lists the probability that the Fed cuts, holds or hikes at each scheduled meeting. Each meeting is locked once; \`p_baseline\` is the baseline.

Tệp \`cau-hoi-lam-phat.csv\` ghi xác suất lạm phát Mỹ của tháng được hỏi đạt từ \`level\` phần trăm trở lên (\`p_at_least\`). Mỗi tháng khoá một lần, trước giờ công bố. \`cau-hoi-lam-phat.csv\` lists the probability that US inflation for the month in question comes in at \`level\` percent or higher (\`p_at_least\`). Each month is locked once, before the release.

Không phải lời khuyên đặt cược hay đầu tư · Not betting or investment advice.
`;
