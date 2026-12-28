import { LEAGUES, leaguePath } from "./leagues.ts";

/**
 * Soát các trang vừa dựng: dung lượng có phình không, liên kết trong trang có trỏ tới chỗ không tồn tại không. Hàm thuần;
 * `worker/jobs/check-build.ts` đọc tệp trong `.next` rồi gọi vào đây.
 */
export type BuiltPage = {
  /** Đường dẫn, ví dụ `/vi/la-liga`. */
  path: string;
  html: string;
  /** Byte sau nén gzip. */
  html_gz: number;
  /** Tổng byte sau nén của các tệp JS trình duyệt mới phải tải ngay. */
  js_gz: number;
};

/**
 * Ngân sách theo KB (1.000 byte). Đo 28/12/2026 với đủ số liệu: HTML nặng nhất 413 KB (La Liga), sau nén 55 KB (trang tài chính), JS 174 KB (trang chủ),
 * trong đó React và Next đã chiếm khoảng 120 KB. Vượt thì tìm phần thừa trước; chỉ nâng số ở đây khi biết rõ phần tăng dùng để làm gì. Phần còn trống để cho biểu đồ cả mùa dài dần tới tháng 5.
 * Chỗ hay thừa nhất: bảng nhiều dòng viết ở máy chủ, vì Next chép lại cả thẻ lẫn kiểu dáng vào trang (xem `components/LeagueTables.tsx`).
 */
export const BUDGET = { html: 520, html_gz: 65, js_gz: 180 } as const;
/** Trang quản trị mang theo trình soạn thảo và chỉ ban biên tập mở. */
const NO_JS_LIMIT = /^\/(vi|en)\/quan-tri$/;
/**
 * Các mục có trang dựng theo lượt xem: thiếu tệp dựng sẵn không có nghĩa là liên kết gãy. Mọi mục khác phải có tệp.
 */
const ON_DEMAND = /^\/(vi\/(tran-dau|van-dong-vien|tin-tuc|kien-thuc)|en\/(matches|athletes|news|knowledge))(\/|$)/;
/** CI dựng trang khi không có cơ sở dữ liệu: trang giải, trang đội, trang chỉ số và câu hỏi khi đó vắng mặt là đúng. Bản có số liệu thì phải có đủ. */
const LEAGUE_PATHS = new Set(LEAGUES.flatMap((l) => [leaguePath("vi", l.key), leaguePath("en", l.key)]));
const needsData = (path: string) => LEAGUE_PATHS.has(path) || /^\/(vi\/(doi-bong|tai-chinh|du-bao|the-thao)|en\/(teams|finance|forecasts|sports))\/./.test(path);
/** "/" do `next.config.ts` chuyển sang "/vi". */
const REDIRECTED = new Set(["/"]);
const isFile = (path: string) => /\.[a-z]{2,5}$/.test(path);

const kb = (bytes: number) => Math.round(bytes / 1000);

export function overBudget(pages: readonly BuiltPage[], budget: Record<keyof typeof BUDGET, number> = BUDGET): string[] {
  return pages.flatMap((p) => {
    const size = Buffer.byteLength(p.html);
    return [
      ...(size > budget.html * 1000 ? [`${p.path}: HTML ${kb(size)} KB, ngân sách ${budget.html} KB`] : []),
      ...(p.html_gz > budget.html_gz * 1000 ? [`${p.path}: HTML sau nén ${kb(p.html_gz)} KB, ngân sách ${budget.html_gz} KB`] : []),
      ...(p.js_gz > budget.js_gz * 1000 && !NO_JS_LIMIT.test(p.path) ? [`${p.path}: JS sau nén ${kb(p.js_gz)} KB, ngân sách ${budget.js_gz} KB`] : []),
    ];
  });
}

const safeDecode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Liên kết trỏ tới trang không có, hoặc tới mục (`#…`) không có trên trang đích. Mỗi đích báo một lần, kèm một trang đang dẫn tới nó. */
export function brokenLinks(pages: readonly BuiltPage[]): string[] {
  const ids = new Map(pages.map((p) => [p.path, new Set([...p.html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!))]));
  const found = new Map<string, string>(), empty = !ids.has(leaguePath("vi"));
  const allowed = (path: string) => ON_DEMAND.test(path) || REDIRECTED.has(path) || isFile(path) || (empty && needsData(path));
  for (const page of pages) {
    const body = page.html.replace(/<script[\s\S]*?<\/script>/g, "");
    for (const [, href] of body.matchAll(/<a\b[^>]* href="((?:\/(?!\/)|#)[^"]*)"/g)) {
      const [full, hash] = href!.replaceAll("&amp;", "&").split("#") as [string, string?];
      const path = safeDecode(full.split("?")[0]!).replace(/(?<=.)\/$/, "") || page.path, target = ids.get(path), key = `${path}${hash ? `#${hash}` : ""}`;
      if (found.has(key)) continue;
      if (target ? hash && !target.has(safeDecode(hash)) : !allowed(path)) found.set(key, page.path);
    }
  }
  return [...found].map(([to, from]) => `${from} dẫn tới ${to}: ${to.includes("#") && ids.has(to.split("#")[0]!) ? "trang đó không có mục này" : "không có trang này"}`);
}
