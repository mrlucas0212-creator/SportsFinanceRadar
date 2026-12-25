import { db } from "@/lib/db";
import { LIVE_TTL, liveRange, type LivePayload, type LiveStatus } from "@/lib/live";

// Trạng thái các trận trong giờ, đọc thẳng cơ sở dữ liệu. Lớp đệm ở máy chủ biên giữ câu trả lời LIVE_TTL giây (lib/edge-cache.ts).
export const dynamic = "force-dynamic";

export async function GET() {
  const now = Date.now(), { from, to } = liveRange(now);
  const headers = { "Cache-Control": `public, max-age=${LIVE_TTL}`, "X-Robots-Tag": "noindex" };
  if (!db) return Response.json({ at: new Date(now).toISOString(), matches: [] } satisfies LivePayload, { headers });
  const [source, rows] = await Promise.all([
    db.from("data_sources").select("key").eq("key", "football-data-org").eq("may_display", true).maybeSingle(),
    db.from("matches").select("id,status,home_score,away_score").gte("kickoff_at", from).lte("kickoff_at", to).order("kickoff_at").limit(200)
      .overrideTypes<{ id: number; status: LiveStatus; home_score: number | null; away_score: number | null }[], { merge: false }>(),
  ]);
  if (source.error || rows.error) return new Response(null, { status: 503 });
  const matches = source.data ? rows.data.map((m) => ({ id: Number(m.id), status: m.status, score: m.home_score !== null && m.away_score !== null ? [m.home_score, m.away_score] as [number, number] : null })) : [];
  return Response.json({ at: new Date(now).toISOString(), matches } satisfies LivePayload, { headers });
}
