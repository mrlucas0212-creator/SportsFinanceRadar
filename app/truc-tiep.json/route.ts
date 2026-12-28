import { db } from "@/lib/db";
import { MOMENT, toMoment, type MomentRow } from "@/lib/football";
import { LIVE_TTL, liveRange, type LivePayload, type LiveStatus } from "@/lib/live";

// Trạng thái các trận trong giờ, đọc thẳng cơ sở dữ liệu. Lớp đệm ở máy chủ biên giữ câu trả lời LIVE_TTL giây (lib/edge-cache.ts).
export const dynamic = "force-dynamic";

export async function GET() {
  const now = Date.now(), { from, to } = liveRange(now);
  const headers = { "Cache-Control": `public, max-age=${LIVE_TTL}`, "X-Robots-Tag": "noindex" };
  if (!db) return Response.json({ at: new Date(now).toISOString(), matches: [] } satisfies LivePayload, { headers });
  const [source, rows, moments] = await Promise.all([
    db.from("data_sources").select("key").eq("key", "football-data-org").eq("may_display", true).maybeSingle(),
    db.from("matches").select("id,status,home_score,away_score").gte("kickoff_at", from).lte("kickoff_at", to).order("kickoff_at").limit(200)
      .overrideTypes<{ id: number; status: LiveStatus; home_score: number | null; away_score: number | null }[], { merge: false }>(),
    // Chưa có bảng (0067) hay đọc lỗi thì chỉ thiếu dòng thời gian, tỉ số vẫn trả.
    db.from("match_moments").select(MOMENT).gte("at", from).order("id").limit(1000).overrideTypes<MomentRow[], { merge: false }>(),
  ]);
  if (source.error || rows.error) return new Response(null, { status: 503 });
  const seen = Map.groupBy(moments.data ?? [], (m) => m.match_id);
  const matches = source.data ? rows.data.map((m) => ({ id: Number(m.id), status: m.status, score: m.home_score !== null && m.away_score !== null ? [m.home_score, m.away_score] as [number, number] : null, ...(seen.has(m.id) && { moments: seen.get(m.id)!.map(toMoment) }) })) : [];
  return Response.json({ at: new Date(now).toISOString(), matches } satisfies LivePayload, { headers });
}
