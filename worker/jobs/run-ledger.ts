// Chạy: npm run export:ledger -- <thư mục>. Ghi du-doan.csv và README.md vào thư mục; nếu ở đó đã có du-doan.csv thì kiểm rằng sổ mới chỉ dài thêm.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { buildLedger, LEDGER_README, type LedgerRow } from "./ledger.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dir = process.argv[2];
if (!url || !key || !dir) throw new Error("Thiếu SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY hoặc thư mục đích");

const db = createClient(url, key, { auth: { persistSession: false } });
mkdirSync(dir, { recursive: true });
const file = join(dir, "du-doan.csv");
const previous = existsSync(file) ? readFileSync(file, "utf8") : null;
// Dòng đã công bố thì tiếp tục xuất dù mô hình của nó về sau đổi trạng thái: sổ cái chỉ được dài thêm.
const published = new Set((previous ?? "").split("\n").slice(1).filter((l) => l !== "").map((l) => Number(l.slice(0, l.indexOf(",")))));
const rows: LedgerRow[] = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db
    .from("predictions")
    .select("id,match_id,source,model_version_id,p_home,p_draw,p_away,kickoff_at,locked_at,content_hash,match:matches!inner(slug_en),model:model_versions(status)")
    .order("id")
    .range(from, from + 999)
    .overrideTypes<(Omit<LedgerRow, "match"> & { match: { slug_en: string }; model: { status: string } | null })[], { merge: false }>();
  if (error) throw new Error(`Supabase: đọc dự đoán: ${error.message}`);
  // Chỉ công bố những gì trang cũng công bố: dự đoán của mô hình còn thử nghiệm thì chưa vào sổ.
  const open = data.filter((r) => published.has(r.id) || r.model === null || r.model.status === "primary" || r.model.status === "retired");
  rows.push(...open.map((r) => ({ id: r.id, match_id: r.match_id, source: r.source, model_version_id: r.model_version_id, kickoff_at: r.kickoff_at, locked_at: r.locked_at, content_hash: r.content_hash, p_home: Number(r.p_home), p_draw: r.p_draw === null ? null : Number(r.p_draw), p_away: Number(r.p_away), match: r.match.slug_en })));
  if (data.length < 1000) break;
}

const ledger = buildLedger(rows, previous);
writeFileSync(file, ledger);
writeFileSync(join(dir, "README.md"), LEDGER_README);
console.log(`Sổ cái: ${rows.length} dự đoán`);
