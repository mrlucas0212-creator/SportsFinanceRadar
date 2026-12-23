import { notFound } from "next/navigation";
import { teamCalendarFile } from "@/components/Football";

// Tệp lịch thi đấu của đội. Dựng lại nhiều nhất mỗi giờ một lần; ứng dụng lịch hỏi lại cũng chỉ nhận bản đã lưu.
export const revalidate = 3600;

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (locale !== "en") notFound(); // Mỗi ngôn ngữ một đường dẫn riêng.
  return new Response(await teamCalendarFile("en", slug, Date.now()), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${slug}.ics"`, "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" },
  });
}
