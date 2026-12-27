// Chạy: npm run export:ledger -- <thư mục>. Ghi du-doan.csv, cau-hoi-tai-chinh.csv, cau-hoi-lam-phat.csv, cau-hoi-fed.csv và README.md vào thư mục; nếu ở đó đã có du-doan.csv thì kiểm rằng sổ mới chỉ dài thêm.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { buildFedLedger, buildLedger, buildThresholdLedger, INFLATION_HEADER, LEDGER_README, THRESHOLD_HEADER, type FedLedgerRow, type LedgerRow, type ThresholdLedgerRow } from "./ledger.ts";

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

type Chance = { id: number; model_version_id: number; probability: number; as_of: string; cause: { period: string; baseline?: number }; model: { status: string }; outcome: { threshold: number; question: { slug_en: string; closes_at: string } } };
/** Mọi xác suất của các câu hỏi có mốc thuộc một loại, kèm những dòng đã công bố dù mô hình về sau đổi trạng thái. */
async function withLevels(kind: "threshold" | "inflation", name: string, header: string): Promise<number> {
  const out: ThresholdLedgerRow[] = [];
  const path = join(dir!, name);
  const before = existsSync(path) ? readFileSync(path, "utf8") : null;
  const shown = new Set((before ?? "").split("\n").slice(1).filter((l) => l !== "").map((l) => Number(l.slice(0, l.indexOf(",")))));
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("probability_history")
      .select("id,model_version_id,probability,as_of,cause,model:model_versions!inner(status),outcome:question_outcomes!inner(threshold,question:questions!inner(slug_en,closes_at,kind))")
      .eq("outcome.question.kind", kind).order("id").range(from, from + 999).overrideTypes<Chance[], { merge: false }>();
    if (error) throw new Error(`Supabase: đọc câu hỏi ${kind}: ${error.message}`);
    const open = data.filter((r) => shown.has(r.id) || r.model.status === "primary" || r.model.status === "retired");
    out.push(...open.map((r) => ({ id: r.id, question: r.outcome.question.slug_en, threshold: Number(r.outcome.threshold), model_version_id: r.model_version_id, probability: Number(r.probability),
      baseline: r.cause.baseline === undefined ? null : Number(r.cause.baseline), data_period: r.cause.period, recorded_at: r.as_of, closes_at: r.outcome.question.closes_at })));
    if (data.length < 1000) break;
  }
  writeFileSync(path, buildThresholdLedger(out, before, header));
  return out.length;
}
const finance = await withLevels("threshold", "cau-hoi-tai-chinh.csv", THRESHOLD_HEADER);
const inflation = await withLevels("inflation", "cau-hoi-lam-phat.csv", INFLATION_HEADER);

type FedChance = { id: number; model_version_id: number; probability: number; as_of: string; cause: { baseline: number }; model: { status: string }; outcome: { move: -1 | 0 | 1; question: { slug_en: string; closes_at: string } } };
const fedFile = join(dir, "cau-hoi-fed.csv");
const fedBefore = existsSync(fedFile) ? readFileSync(fedFile, "utf8") : null;
const fedShown = new Set((fedBefore ?? "").split("\n").slice(1).filter((l) => l !== "").map((l) => Number(l.slice(0, l.indexOf(",")))));
// Bảy, tám cuộc họp mỗi năm, ba dòng một cuộc: 1.000 dòng đủ hơn bốn mươi năm.
const fed = await db
  .from("probability_history")
  .select("id,model_version_id,probability,as_of,cause,model:model_versions!inner(status),outcome:question_outcomes!inner(move,question:questions!inner(slug_en,closes_at,kind))")
  .eq("outcome.question.kind", "fed_meeting").order("id").limit(1000).overrideTypes<FedChance[], { merge: false }>();
if (fed.error) throw new Error(`Supabase: đọc câu hỏi cuộc họp Fed: ${fed.error.message}`);
const fedRows: FedLedgerRow[] = fed.data.filter((r) => fedShown.has(r.id) || r.model.status === "primary" || r.model.status === "retired")
  .map((r) => ({ id: r.id, question: r.outcome.question.slug_en, move: r.outcome.move, model_version_id: r.model_version_id, probability: Number(r.probability), baseline: Number(r.cause.baseline), recorded_at: r.as_of, closes_at: r.outcome.question.closes_at }));
writeFileSync(fedFile, buildFedLedger(fedRows, fedBefore));
console.log(`Sổ cái: ${rows.length} dự đoán, ${finance} xác suất tài chính, ${inflation} xác suất lạm phát, ${fedRows.length} xác suất cuộc họp Fed`);
