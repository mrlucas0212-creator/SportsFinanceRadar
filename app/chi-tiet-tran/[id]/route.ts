import { DETAIL, toDetail, type DetailRow } from "@/lib/football";
import { db } from "@/lib/db";
import { DETAIL_TTL } from "@/lib/match-detail";

// Chi tiết một trận cho trang trận đang mở. Không phải API công khai: nguồn không cho cấp lại dữ liệu, nên không giới thiệu ở đâu và không cho máy tìm kiếm.
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, headers = { "Cache-Control": `public, max-age=${DETAIL_TTL}`, "X-Robots-Tag": "noindex" };
  if (!/^\d{1,9}$/.test(id)) return new Response(null, { status: 404 });
  if (!db) return Response.json({ detail: null }, { headers });
  const { data, error } = await db.from("match_details").select(DETAIL).eq("match_id", Number(id)).maybeSingle().overrideTypes<DetailRow, { merge: false }>();
  if (error) return new Response(null, { status: 503 });
  return Response.json({ detail: data && toDetail(data) }, { headers });
}
