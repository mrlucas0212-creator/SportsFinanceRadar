// Chép trang dựng sẵn vào thư mục tệp tĩnh của Worker, để lượt xem không tính vào hạn 100.000 lượt mỗi ngày. Chạy sau `opennextjs-cloudflare build`.
//   npm run static:pages
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { DATA_FILES, fileOf, monthFiles, planFiles, staticPaths, type Prerendered } from "../../lib/static-pages.ts";

const from = join(".next", "server", "app"), to = join(".open-next", "assets"), cache = join(".open-next", "cache");
if (!existsSync(to) || !existsSync(cache)) throw new Error("Chưa có bản dựng của OpenNext: chạy `npx opennextjs-cloudflare build` trước.");
const statusOf = (path: string) => (JSON.parse(readFileSync(join(from, `${path.slice(1)}.meta`), "utf8")) as { status?: number }).status ?? 200;
const manifest = JSON.parse(readFileSync(join(".next", "prerender-manifest.json"), "utf8")) as Prerendered;
const paths = staticPaths(manifest, statusOf);
const missing = paths.filter((p) => !existsSync(join(from, fileOf(p))));
if (paths.length === 0 || missing.length > 0) throw new Error(`Bản dựng không như mong đợi: ${paths.length} trang tĩnh, thiếu tệp của ${missing.length} trang (${missing.slice(0, 3).join(", ")}).`);

for (const p of paths) {
  const file = join(to, fileOf(p));
  mkdirSync(dirname(file), { recursive: true });
  cpSync(join(from, fileOf(p)), file);
}
// Thiếu thì dừng: đặt lên mà không có tệp này là ô tìm kiếm im lặng ở mọi trang, hay lịch cả mùa không mở được.
mkdirSync(join(to, "lich-thang"), { recursive: true });
for (const p of [...DATA_FILES, ...monthFiles(manifest)]) cpSync(join(from, `${p.slice(1)}.body`), join(to, p.slice(1)));
// Kho đệm của OpenNext được chép vào cùng chỗ lúc triển khai. Trang đã phát tĩnh thì không cần bản thứ hai ở đó.
const build = join(cache, readFileSync(join(".next", "BUILD_ID"), "utf8").trim());
const served = new Set(paths.map((p) => `${p}.cache`));
// Next đặt bản đệm ở `route-cache/<loại>/<mã>/$/vi/….cache`; phần sau dấu `$` là đường dẫn của trang.
const twins = (existsSync(build) ? readdirSync(build, { recursive: true, encoding: "utf8" }) : []).filter((f) => served.has(f.split(sep).join("/").split("/$").at(-1)!));
for (const f of twins) rmSync(join(build, f));

const count = (dir: string) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length : 0);
const fetched = join(cache, "__fetch"), answers = count(fetched), plan = planFiles(count(to) + count(cache) - answers, answers);
if (plan.dropAnswers) rmSync(fetched, { recursive: true });
console.log(`Phát tĩnh ${paths.length} trang. Bản triển khai khoảng ${plan.total} trên 20.000 tệp.`);
if (twins.length !== paths.length) console.log(`::warning::Chỉ bỏ được ${twins.length} trên ${paths.length} bản đệm trùng; cách Next đặt tên kho đệm có thể đã đổi.`);
if (plan.note) console.log(`::warning::${plan.note}`);
