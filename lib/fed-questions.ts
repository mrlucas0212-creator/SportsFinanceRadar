import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import { chancesOf, type ChanceRow, type ClosedFed, type Move, type OpenFed } from "./fed-view";

type Row = { id: number; title_vi: string; title_en: string; resolution_rule_vi: string; resolution_rule_en: string; closes_at: string; status: string; resolved_value: number | null; question_outcomes: { move: Move; happened: boolean | null }[] };
export type FedQuestions = { open: OpenFed | null; closed: ClosedFed[] };

/** Câu đang mở về cuộc họp tới của Fed và các cuộc đã chấm gần đây. */
export const getFedQuestions = cache(async (): Promise<FedQuestions> => {
  if (!db) return { open: null, closed: [] };
  const { data, error } = await db.from("questions").select("id,title_vi,title_en,resolution_rule_vi,resolution_rule_en,closes_at,status,resolved_value,question_outcomes(move,happened)")
    .eq("kind", "fed_meeting").order("closes_at", { ascending: false }).limit(9).overrideTypes<Row[], { merge: false }>();
  if (error) fail("câu hỏi cuộc họp Fed", error.message);
  const current = data.find((q) => q.status === "open");
  const done = data.filter((q) => q.status === "resolved" && q.resolved_value !== null);
  const [history, scores] = await Promise.all([
    current ? db.from("probability_history").select("probability,as_of,cause,outcome:question_outcomes!inner(move,question_id)").eq("outcome.question_id", current.id).order("as_of").limit(30)
      .overrideTypes<(Omit<ChanceRow, "move"> & { outcome: { move: Move } })[], { merge: false }>() : null,
    done.length > 0 ? db.from("fed_scores").select("question_id,brier,brier_base").in("question_id", done.map((q) => q.id)).order("locked_at")
      .overrideTypes<{ question_id: number; brier: number; brier_base: number }[], { merge: false }>() : null,
  ]);
  if (history?.error) fail("xác suất cuộc họp Fed", history.error.message);
  if (scores?.error) fail("điểm cuộc họp Fed", scores.error.message);
  const found = chancesOf((history?.data ?? []).map((r) => ({ move: Number(r.outcome.move) as Move, probability: Number(r.probability), as_of: r.as_of, cause: { baseline: Number(r.cause.baseline), upper: Number(r.cause.upper), ...(r.cause.bill_yield !== undefined && { bill_yield: Number(r.cause.bill_yield) }) } })));
  const common = (q: Row) => ({ id: Number(q.id), title: { vi: q.title_vi, en: q.title_en }, meets_on: new Date(q.closes_at).toISOString().slice(0, 10) });
  return {
    open: current && found ? { ...common(current), rule: { vi: current.resolution_rule_vi, en: current.resolution_rule_en }, ...found } : null,
    closed: done.flatMap((q) => {
      const s = scores?.data?.find((x) => Number(x.question_id) === Number(q.id));
      const hit = q.question_outcomes.find((o) => o.happened);
      return s && hit ? [{ ...common(q), move: Number(hit.move) as Move, upper: Number(q.resolved_value), brier: Number(s.brier), base: Number(s.brier_base) }] : [];
    }),
  };
});
