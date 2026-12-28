import "server-only";
import { db, fail } from "./db";
import type { Fact } from "./fact-suggest";
import { financeNeeds, type FinanceSite, type LedgerRow } from "./finance-facts";
import type { Locale } from "./i18n";
import { buildIndicators, fromDb } from "./indicator-load";
import { getIndicators } from "./indicators";

const DAY = 86_400_000;
const MOVES: Record<string, string> = { "-1": "cut", "0": "hold", "1": "hike" };

/** Lần khoá đầu tiên của một câu hỏi: đúng những dòng đầu của câu đó trong sổ cái công khai. */
async function firstLock(slug: string): Promise<LedgerRow[]> {
  const { data, error } = await db!.from("probability_history").select("probability,as_of,outcome:question_outcomes!inner(move,threshold,question:questions!inner(slug_en,closes_at))")
    .eq("outcome.question.slug_en", slug).order("as_of").order("id").limit(30)
    .overrideTypes<{ probability: number; as_of: string; outcome: { move: number | null; threshold: number | null; question: { slug_en: string; closes_at: string } } }[], { merge: false }>();
  if (error) fail(`xác suất câu hỏi ${slug}`, error.message);
  // Sổ cái ghi sáu chữ số lẻ; làm tròn giống hệt để cùng ra một con số phần trăm.
  return data.map((r) => ({ question: slug, outcome: r.outcome.move === null ? String(Number(r.outcome.threshold)) : MOVES[`${Number(r.outcome.move)}`]!, p: Number(Number(r.probability).toFixed(6)), recorded_at: r.as_of, closes_at: r.outcome.question.closes_at }));
}

/** Số để kiểm các bài tài chính đang đăng: đủ lùi tới kỳ sớm nhất các bài nhắc tới, và lần khoá đầu của các câu hỏi được dẫn. */
export async function getFinanceSite(articles: readonly { lang: Locale; facts: readonly Fact[] }[], now: Date): Promise<FinanceSite> {
  const shown = await getIndicators(), needs = articles.map((a) => financeNeeds(a.facts, a.lang, shown));
  if (!db) return { items: shown, ledger: [], now: now.getTime() };
  const since = needs.flatMap((n) => n.since ?? []).sort()[0];
  // Lùi thêm hơn một năm: chỉ số so với cùng kỳ cần số của năm trước.
  const from = since && new Date(Date.parse(since) - 400 * DAY).toISOString().slice(0, 10);
  const [items, locks] = await Promise.all([from ? fromDb(db, from).then((raw) => buildIndicators(raw, "live")) : shown, Promise.all([...new Set(needs.flatMap((n) => n.questions))].map(firstLock))]);
  return { items, ledger: locks.flat(), now: now.getTime() };
}
