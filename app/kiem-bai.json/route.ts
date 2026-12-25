import { auditArticles } from "@/lib/audit-source";

// Kiểm lại mọi bài đang đăng, chạy một lần khi dựng trang, tức sau mỗi lượt nạp số liệu. Chỉ gồm điều ai cũng thấy được trên trang: bài công khai và số công khai.
export const dynamic = "force-static";

export async function GET() {
  return Response.json(await auditArticles(new Date()), { headers: { "X-Robots-Tag": "noindex" } });
}
