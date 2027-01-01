/**
 * Trang dựng sẵn phát như tệp tĩnh. Cloudflare không tính yêu cầu tới tệp tĩnh vào hạn 100.000 lượt mỗi ngày của Worker,
 * và khi hết hạn thì tệp tĩnh vẫn mở được. Chỉ trang dựng theo lượt xem (bài viết, kho tri thức, trận chưa dựng sẵn) mới còn qua Worker.
 */
import { ttlOf } from "./edge-cache.ts";
import { LOCALES } from "./i18n.ts";
import { searchFile } from "./search.ts";

export type Prerendered = { routes: Record<string, unknown> };

/** Số tệp tối đa của một bản triển khai ở gói miễn phí; quá số này thì Cloudflare từ chối cả bản triển khai. */
export const MAX_FILES = 20_000;
const ROOM = 1_000;

/**
 * Phần lớn số tệp là câu trả lời của cơ sở dữ liệu mà Next cất lại lúc dựng (`answers`), khoảng tám tệp mỗi trang, nên thêm giải là tăng nhanh.
 * Sắp chạm trần thì bỏ phần đó: trang dựng theo lượt xem phải hỏi lại cơ sở dữ liệu ở lượt đầu, nhưng số liệu mới vẫn lên trang được.
 */
export function planFiles(kept: number, answers: number): { total: number; dropAnswers: boolean; note: string | null } {
  const all = kept + answers, limit = MAX_FILES - ROOM;
  if (all > limit) return { total: kept, dropAnswers: true, note: `Bản triển khai có ${all} tệp, sắp chạm trần ${MAX_FILES}: đã bỏ ${answers} câu trả lời cất sẵn${kept > limit ? `, vẫn còn ${kept} tệp` : ""}.` };
  return { total: all, dropAnswers: false, note: all > limit * 0.8 ? `Bản triển khai đã có ${all} trên ${MAX_FILES} tệp. Thêm giải nữa thì xem lại số tệp trước.` : null };
}

/**
 * Đường dẫn được phát tĩnh: trang VI và EN dựng ra mã 200. Trang quản trị và trang ban biên tập đổi ngoài lượt triển khai thì không.
 * `statusOf`: mã Next ghi trong tệp `.meta` cạnh trang (danh sách của Next không có). Tệp tĩnh luôn trả 200, nên trang 404 phải ở lại Worker.
 */
export function staticPaths(manifest: Prerendered, statusOf: (path: string) => number): string[] {
  const page = ttlOf("/vi");
  return Object.keys(manifest.routes)
    .filter((path) => /^\/(vi|en)(\/[a-z0-9-]+)*$/.test(path) && ttlOf(path) === page && statusOf(path) === 200)
    .sort();
}

/** Tệp dữ liệu dựng sẵn cũng phát tĩnh. Trang tìm kiếm tải tệp này mỗi lần mở, nên không để nó tính vào hạn của Worker. */
export const DATA_FILES = LOCALES.map(searchFile);
/** Lịch từng tháng của trang chủ (`app/lich-thang`): số tệp theo độ dài của mùa. */
export const monthFiles = (manifest: Prerendered): string[] => Object.keys(manifest.routes).filter((path) => /^\/lich-thang\/(vi|en)-\d{4}-\d{2}\.json$/.test(path)).sort();

/** Tệp đặt trang lên, theo cách Cloudflare tìm: `/vi/bang-diem` → `vi/bang-diem.html`. */
export const fileOf = (path: string) => `${path.slice(1)}.html`;

/**
 * Speculation Rules: người đọc rê chuột hoặc chạm vào liên kết thì trình duyệt tải trước trang đó. Trình duyệt chưa hỗ trợ thì bỏ qua.
 * Trang qua Worker không được tải trước, vì mỗi lần tải trước là một lượt tính vào hạn.
 */
const DYNAMIC = ["/vi/tin-tuc", "/vi/tac-gia", "/vi/kien-thuc", "/vi/chuyen-muc", "/en/news", "/en/authors", "/en/knowledge", "/vi/quan-tri", "/en/quan-tri"];
export const PREFETCH_RULES = {
  prefetch: [{
    where: { and: [{ href_matches: ["/vi", "/vi/*", "/en", "/en/*"] }, { not: { href_matches: DYNAMIC.flatMap((p) => [p, `${p}?*`, `${p}/*`]) } }] },
    eagerness: "moderate",
  }],
} as const;

/**
 * Trang tĩnh không đi qua Worker nên không nhận được chuyển hướng 301 về tên miền chính; đoạn mã này làm thay cho người đọc mở địa chỉ cũ.
 * Máy tìm kiếm đã có thẻ canonical. Rỗng khi chưa có tên miền riêng.
 */
export function homeScript(siteUrl: string): string {
  const url = URL.canParse(siteUrl) ? new URL(siteUrl) : null;
  if (!url || url.protocol !== "https:" || url.host.endsWith(".workers.dev")) return "";
  return `if(location.host!==${JSON.stringify(url.host)})location.replace(${JSON.stringify(url.origin)}+location.pathname+location.search+location.hash);`;
}
