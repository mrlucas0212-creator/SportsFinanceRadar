import { searchList } from "@/lib/search-items";

// Danh sách cho ô tìm kiếm, dựng một lần sau mỗi lượt nạp số liệu và phát như tệp tĩnh (`worker/jobs/static-pages.ts`).
export const dynamic = "force-static";

export const GET = async () => Response.json(await searchList("vi"), { headers: { "X-Robots-Tag": "noindex" } });
