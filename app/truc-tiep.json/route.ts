import { db } from "@/lib/db";
import { MOMENT, toMoment, type MomentRow } from "@/lib/football";
import { lateRange, LIVE_TTL, liveRange, shownStatus, type LivePayload, type LiveStatus } from "@/lib/live";
import { keyEvents, parseDetail } from "@/lib/match-detail";

// Trạng thái các trận trong giờ, đọc thẳng cơ sở dữ liệu. Lớp đệm ở máy chủ biên giữ câu trả lời LIVE_TTL giây (lib/edge-cache.ts).
export const dynamic = "force-dynamic";

type DetailRow = { match_id: number; clock: number | null; clock_at?: string | null; ended_at?: string | null; events_at: string; events: unknown };
/** `ended_at` có từ 0075: nguồn nhanh báo hết trận. Cơ sở dữ liệu chưa có cột thì đọc lại không kèm nó. */
async function readDetails(from: string) {
  const ask = (columns: string) => db!.from("match_details").select(columns).gte("events_at", from).limit(200).overrideTypes<DetailRow[], { merge: false }>();
  const got = await ask("match_id,clock,clock_at,ended_at,events_at,events");
  return got.error ? ask("match_id,clock,clock_at,events_at,events") : got;
}

export async function GET() {
  const now = Date.now(), { from, to } = liveRange(now), late = lateRange(now);
  const headers = { "Cache-Control": `public, max-age=${LIVE_TTL}`, "X-Robots-Tag": "noindex" };
  if (!db) return Response.json({ at: new Date(now).toISOString(), matches: [] } satisfies LivePayload, { headers });
  const [source, rows, moments, details, older] = await Promise.all([
    db.from("data_sources").select("key").eq("key", "football-data-org").eq("may_display", true).maybeSingle(),
    db.from("matches").select("id,status,home_score,away_score").gte("kickoff_at", from).lte("kickoff_at", to).order("kickoff_at").limit(200)
      .overrideTypes<{ id: number; status: LiveStatus; home_score: number | null; away_score: number | null }[], { merge: false }>(),
    // Chưa có bảng (0067) hay đọc lỗi thì chỉ thiếu dòng thời gian, tỉ số vẫn trả.
    db.from("match_moments").select(MOMENT).gte("at", from).order("id").limit(1000).overrideTypes<MomentRow[], { merge: false }>(),
    // Phút thi đấu, người ghi bàn, thẻ đỏ từ nguồn nhanh (0069). Thiếu thì hàng của trận chỉ có tỉ số.
    readDetails(from),
    // Trận đã qua khung giờ: chỉ trạng thái và tỉ số, cho trang dựng trước khi có kết quả. Đọc lỗi thì chỉ thiếu phần này.
    db.from("matches").select("id,status,home_score,away_score,match_details(ended_at)").gte("kickoff_at", late.from).lt("kickoff_at", late.to).in("status", ["live", "halftime", "finished"]).order("kickoff_at").limit(200)
      .overrideTypes<{ id: number; status: LiveStatus; home_score: number | null; away_score: number | null; match_details: { ended_at: string | null } | null }[], { merge: false }>(),
  ]);
  if (source.error || rows.error) return new Response(null, { status: 503 });
  const seen = Map.groupBy(moments.data ?? [], (m) => m.match_id);
  const more = new Map((details.data ?? []).map((d) => [Number(d.match_id), d]));
  const extra = (id: number, status: LiveStatus, score: [number, number] | null) => {
    const row = more.get(id), detail = row && parseDetail({ events: row.events, clock: row.clock });
    if (!row || (status !== "live" && status !== "halftime" && status !== "finished")) return {};
    return { ...(status === "live" && row.clock !== null && { clock: { m: row.clock, at: row.clock_at ?? row.events_at } }), ...(detail && { key: keyEvents(detail, score, status === "finished") }) };
  };
  const scoreOf = (m: { home_score: number | null; away_score: number | null }) => m.home_score !== null && m.away_score !== null ? [m.home_score, m.away_score] as [number, number] : null;
  const matches = source.data ? [...(older.data ?? []).map((m) => ({ id: Number(m.id), status: shownStatus(m.status, m.match_details?.ended_at, now), score: scoreOf(m) })), ...rows.data.map((m) => {
    const id = Number(m.id), score = scoreOf(m);
    const status = shownStatus(m.status, more.get(id)?.ended_at, now);
    return { id, status, score, ...(seen.has(m.id) && { moments: seen.get(m.id)!.map(toMoment) }), ...extra(id, status, score) };
  })] : [];
  return Response.json({ at: new Date(now).toISOString(), matches } satisfies LivePayload, { headers });
}
