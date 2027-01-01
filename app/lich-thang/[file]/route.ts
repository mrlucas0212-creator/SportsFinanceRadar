import { boardMonth, boardMonths } from "@/lib/board-load";
import { LOCALES, type Locale } from "@/lib/i18n";

// Lịch một tháng của mọi giải cho trang chủ: `/lich-thang/vi-2027-01.json`. Dựng sau mỗi lượt nạp số liệu và phát như tệp tĩnh (`worker/jobs/static-pages.ts`).
export const dynamic = "force-static";
export const dynamicParams = false;

export const generateStaticParams = async () => (await boardMonths()).flatMap((month) => LOCALES.map((l) => ({ file: `${l}-${month}.json` })));

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const got = /^(vi|en)-(\d{4}-\d{2})\.json$/.exec((await params).file);
  if (!got) return new Response(null, { status: 404 });
  return Response.json(await boardMonth(got[1] as Locale, got[2]!), { headers: { "X-Robots-Tag": "noindex" } });
}
