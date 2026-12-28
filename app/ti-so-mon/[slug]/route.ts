import { getGamesAround, getSportLeagues } from "@/lib/sports-data";
import { GAMES_TTL } from "@/lib/sports";

// Trận quanh lúc này cho trang đa môn đang mở. Không phải API công khai: nguồn không cho cấp lại dữ liệu, nên không giới thiệu ở đâu và không cho máy tìm kiếm.
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, all = await getSportLeagues();
  const leagues = slug === "tat-ca" ? all : all.filter((l) => l.slug === slug || `mon-${l.sport}` === slug);
  if (leagues.length === 0) return new Response(null, { status: 404 });
  return Response.json({ games: await getGamesAround(leagues, Date.now(), 14, 10) }, { headers: { "Cache-Control": `public, max-age=${GAMES_TTL}`, "X-Robots-Tag": "noindex" } });
}
