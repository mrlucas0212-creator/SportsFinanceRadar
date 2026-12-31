// Soát bản vừa dựng trong `.next`: dung lượng từng trang và liên kết gãy (`lib/built-pages.ts`). Chạy sau `npm run build`.
//   npm run check:build             có vấn đề thì thoát mã 1 (CI, trước khi gộp)
//   npm run check:build -- --warn   chỉ cảnh báo (lúc đặt trang: số liệu nhiều lên không được làm trang ngừng cập nhật)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { DATA_FILES } from "../../lib/static-pages.ts";
import { brokenLinks, overBudget, type BuiltPage } from "../../lib/built-pages.ts";

/** Danh sách tìm kiếm chỉ tải ở trang tìm kiếm, sau khi trang đã hiện, nên được rộng hơn trang. */
const LIST_LIMIT = 150;
const root = join(".next", "server", "app"), warn = process.argv.includes("--warn");
if (!existsSync(root)) throw new Error("Chưa có bản dựng: chạy `npm run build` trước.");
const sizes = new Map<string, number>();
const jsSize = (src: string) => {
  const known = sizes.get(src);
  if (known !== undefined) return known;
  const size = gzipSync(readFileSync(join(".next", src.slice("/_next/".length)))).length;
  sizes.set(src, size);
  return size;
};
const pages: BuiltPage[] = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html")).map((f) => {
  const html = readFileSync(join(root, f), "utf8");
  // Tệp `noModule` chỉ dành cho trình duyệt rất cũ, trình duyệt mới không tải.
  const scripts = new Set([...html.matchAll(/<script\b[^>]*>/g)].filter(([tag]) => !/nomodule/i.test(tag)).flatMap(([tag]) => tag.match(/ src="(\/_next\/static\/[^"?]+\.js)/)?.[1] ?? []));
  return { path: `/${f.slice(0, -".html".length).split(sep).join("/")}`, html, html_gz: gzipSync(html).length, js_gz: [...scripts].reduce((sum, s) => sum + jsSize(s), 0) };
});
// Không đọc ra trang hay tệp JS nào thì phép kiểm này đang không kiểm gì cả: phải báo đỏ chứ không được coi là đạt.
if (pages.length === 0 || sizes.size === 0) throw new Error("Không đọc được trang nào hoặc tệp JS nào trong bản dựng; cấu trúc `.next` có thể đã đổi.");

const top = (name: string, size: (p: BuiltPage) => number) => { const p = pages.reduce((a, b) => (size(b) > size(a) ? b : a)); console.log(`  ${name}: ${Math.round(size(p) / 1000)} KB (${p.path})`); };
console.log(`Đã soát ${pages.length} trang dựng sẵn. Nặng nhất:`);
top("HTML", (p) => Buffer.byteLength(p.html));
top("HTML sau nén", (p) => p.html_gz);
top("JS sau nén", (p) => (p.path.endsWith("/quan-tri") ? 0 : p.js_gz));
const lists = DATA_FILES.map((path) => ({ path, size: gzipSync(readFileSync(join(root, `${path.slice(1)}.body`))).length }));
for (const l of lists) console.log(`  ${l.path} sau nén: ${Math.round(l.size / 1000)} KB`);
const problems = [...overBudget(pages), ...brokenLinks(pages), ...lists.filter((l) => l.size > LIST_LIMIT * 1000).map((l) => `${l.path}: sau nén ${Math.round(l.size / 1000)} KB, ngân sách ${LIST_LIMIT} KB`)];
// Một lỗi ở khung trang sẽ lặp lại ở mọi trang: in vừa đủ để thấy, kèm tổng số.
for (const p of problems.slice(0, 20)) console.log(`::${warn ? "warning" : "error"}::${p}`);
if (problems.length > 20) console.log(`… và ${problems.length - 20} vấn đề nữa.`);
if (problems.length === 0) console.log("Không trang nào vượt ngân sách, không liên kết nào gãy.");
else if (!warn) process.exit(1);
