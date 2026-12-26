import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import { marksOf, type ClosedQuestion, type OpenQuestion } from "./threshold-view";

type Row = { id: number; title_vi: string; title_en: string; resolution_rule_vi: string; resolution_rule_en: string; closes_at: string; status: string; resolved_value: number | null; resolved_period: string | null; indicator: { slug_en: string } };
export type ThresholdQuestions = { open: OpenQuestion | null; closed: ClosedQuestion[] };

/** Câu đang mở và các câu đã chấm gần đây của một chỉ số (theo slug tiếng Anh). */
export const getThresholdQuestions = cache(async (slug: string): Promise<ThresholdQuestions> => {
  if (!db) return { open: null, closed: [] };
  const { data, error } = await db.from("questions").select("id,title_vi,title_en,resolution_rule_vi,resolution_rule_en,closes_at,status,resolved_value,resolved_period,indicator:indicators!inner(slug_en)")
    .eq("kind", "threshold").eq("indicator.slug_en", slug).order("closes_at", { ascending: false }).limit(13).overrideTypes<Row[], { merge: false }>();
  if (error) fail("câu hỏi ngưỡng", error.message);
  const title = (q: Row) => ({ vi: q.title_vi, en: q.title_en });
  const day = (q: Row) => new Date(q.closes_at).toISOString().slice(0, 10);
  const current = data.find((q) => q.status === "open");
  const done = data.filter((q) => q.status === "resolved" && q.resolved_value !== null && q.resolved_period !== null);
  const [history, scores] = await Promise.all([
    current ? db.from("probability_history").select("probability,as_of,cause,outcome:question_outcomes!inner(threshold,question_id)").eq("outcome.question_id", current.id).order("as_of").limit(1000)
      .overrideTypes<{ probability: number; as_of: string; cause: { period: string }; outcome: { threshold: number } }[], { merge: false }>() : null,
    done.length > 0 ? db.from("threshold_scores").select("question_id,locked_at,brier,brier_base").in("question_id", done.map((q) => q.id)).order("locked_at")
      .overrideTypes<{ question_id: number; brier: number; brier_base: number }[], { merge: false }>() : null,
  ]);
  if (history?.error) fail("xác suất của câu hỏi ngưỡng", history.error.message);
  if (scores?.error) fail("điểm của câu hỏi ngưỡng", scores.error.message);
  const marks = marksOf((history?.data ?? []).map((r) => ({ threshold: Number(r.outcome.threshold), probability: Number(r.probability), as_of: r.as_of, period: r.cause.period })));
  return {
    open: current && marks ? { id: Number(current.id), title: title(current), rule: { vi: current.resolution_rule_vi, en: current.resolution_rule_en }, closes_on: day(current), ...marks } : null,
    closed: done.flatMap((q) => {
      const s = scores?.data?.find((x) => Number(x.question_id) === Number(q.id));
      return s ? [{ id: Number(q.id), title: title(q), closes_on: day(q), value: Number(q.resolved_value), period: String(q.resolved_period), brier: Number(s.brier), base: Number(s.brier_base) }] : [];
    }),
  };
});
