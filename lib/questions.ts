import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import { isFeatured, LEAGUES, type LeagueKey } from "./leagues";
import { baseline, KINDS, lines, type Line, type Moved, type Question, type QuestionKind, type Run } from "./question-view";

type Row = { id: number; kind: string; slug_vi: string; slug_en: string; title_vi: string; title_en: string; season_id: number; season: { competitions: { slug_en: string } } };

/** Câu hỏi đang mở của các giải có mô hình. Câu hỏi vòng phân hạng Champions League chưa có trang riêng vì giải đó không nằm trong `LEAGUES`. */
export const getQuestions = cache(async (): Promise<Question[]> => {
  if (!db) return [];
  const { data, error } = await db.from("questions").select("id,kind,slug_vi,slug_en,title_vi,title_en,season_id,season:seasons!inner(competitions!inner(slug_en))")
    .eq("status", "open").order("id").limit(1000).overrideTypes<Row[], { merge: false }>();
  if (error) fail("câu hỏi của mùa", error.message);
  return data.flatMap((q) => {
    const league = LEAGUES.find((l) => l.key === q.season.competitions.slug_en)?.key as LeagueKey | undefined;
    const kind = KINDS.find((k) => k === q.kind);
    return league && isFeatured(league) && kind
      ? [{ id: Number(q.id), kind, slug: { vi: q.slug_vi, en: q.slug_en }, title: { vi: q.title_vi, en: q.title_en }, season_id: Number(q.season_id), league }]
      : [];
  });
});

export type Board = { as_of: string; iterations: number; /** Mốc của lần để so; null khi chưa có lần nào cách khoảng 7 ngày. */ before: string | null; kinds: Map<QuestionKind, Line[]>; /** Vì sao con số đổi, khoá `loại:đội`. */ moved: Map<string, Moved> };

/** Lần mô phỏng mới nhất của một mùa, kèm thay đổi so với lần cách đó khoảng 7 ngày. Hai lượt hỏi nhỏ, không đọc cả lịch sử. */
export const getBoard = cache(async (seasonId: number): Promise<Board | null> => {
  if (!db) return null;
  const runs = await db.from("simulation_runs").select("id,as_of,iterations").eq("season_id", seasonId).order("as_of", { ascending: false }).limit(400).overrideTypes<Run[], { merge: false }>();
  if (runs.error) fail("các lần mô phỏng mùa", runs.error.message);
  const latest = runs.data[0];
  if (!latest) return null;
  const before = baseline(runs.data, 7);
  const { data, error } = await db.from("probability_history").select("simulation_run_id,probability,cause,outcome:question_outcomes!inner(team_id,question:questions!inner(kind))")
    .in("simulation_run_id", before ? [latest.id, before.id] : [latest.id]).limit(1000)
    .overrideTypes<{ simulation_run_id: number; probability: number; cause: { moved?: Moved } | null; outcome: { team_id: number; question: { kind: string } } }[], { merge: false }>();
  if (error) fail("xác suất của câu hỏi", error.message);
  const pick = (run: number, kind: string) => new Map(data.filter((r) => Number(r.simulation_run_id) === Number(run) && r.outcome.question.kind === kind).map((r) => [Number(r.outcome.team_id), Number(r.probability)]));
  const kinds = new Map(KINDS.map((k) => [k, lines(pick(latest.id, k), before ? pick(before.id, k) : null)] as const).filter(([, list]) => list.length > 0));
  const moved = new Map(data.flatMap((r) => (Number(r.simulation_run_id) === Number(latest.id) && r.cause?.moved ? [[`${r.outcome.question.kind}:${r.outcome.team_id}`, r.cause.moved] as const] : [])));
  return { as_of: String(latest.as_of), iterations: Number(latest.iterations), before: before ? String(before.as_of) : null, kinds, moved };
});
