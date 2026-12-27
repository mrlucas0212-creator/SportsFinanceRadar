import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import { levelsOf, type ClosedInflation, type LevelRow, type OpenInflation } from "./inflation-question";

type Row = { id: number; title_vi: string; title_en: string; resolution_rule_vi: string; resolution_rule_en: string; closes_at: string; target_period: string; status: string; resolved_value: number | null };
export type InflationQuestions = { open: OpenInflation | null; closed: ClosedInflation[] };

/** Câu đang mở về số lạm phát kỳ tới và các tháng đã chấm gần đây. Câu bị huỷ vì nguồn không công bố thì không hiện. */
export const getInflationQuestions = cache(async (): Promise<InflationQuestions> => {
  if (!db) return { open: null, closed: [] };
  const { data, error } = await db.from("questions").select("id,title_vi,title_en,resolution_rule_vi,resolution_rule_en,closes_at,target_period,status,resolved_value")
    .eq("kind", "inflation").order("target_period", { ascending: false }).limit(13).overrideTypes<Row[], { merge: false }>();
  if (error) fail("câu hỏi lạm phát", error.message);
  const current = data.find((q) => q.status === "open");
  const done = data.filter((q) => q.status === "resolved" && q.resolved_value !== null);
  const [history, scores] = await Promise.all([
    current ? db.from("probability_history").select("probability,as_of,cause,outcome:question_outcomes!inner(threshold,question_id)").eq("outcome.question_id", current.id).order("as_of").limit(30)
      .overrideTypes<(Omit<LevelRow, "threshold"> & { outcome: { threshold: number } })[], { merge: false }>() : null,
    done.length > 0 ? db.from("inflation_scores").select("question_id,brier,brier_base").in("question_id", done.map((q) => q.id)).order("locked_at")
      .overrideTypes<{ question_id: number; brier: number; brier_base: number }[], { merge: false }>() : null,
  ]);
  if (history?.error) fail("xác suất lạm phát", history.error.message);
  if (scores?.error) fail("điểm câu hỏi lạm phát", scores.error.message);
  const found = levelsOf((history?.data ?? []).map((r) => ({ threshold: Number(r.outcome.threshold), probability: Number(r.probability), as_of: r.as_of, cause: { baseline: Number(r.cause.baseline), latest: Number(r.cause.latest) } })));
  const common = (q: Row) => ({ id: Number(q.id), title: { vi: q.title_vi, en: q.title_en }, month: String(q.target_period) });
  return {
    open: current && found ? { ...common(current), rule: { vi: current.resolution_rule_vi, en: current.resolution_rule_en }, closes_at: current.closes_at, ...found } : null,
    closed: done.flatMap((q) => {
      const s = scores?.data?.find((x) => Number(x.question_id) === Number(q.id));
      return s ? [{ ...common(q), value: Number(q.resolved_value), brier: Number(s.brier), base: Number(s.brier_base) }] : [];
    }),
  };
});
