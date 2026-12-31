// Kiểm trang thật từ bên ngoài: tình trạng dữ liệu còn tươi và các trang chính mở được. Có vấn đề thì thoát mã 1 để GitHub báo đỏ và gửi thư.
import type { AuditFile } from "../../lib/article-audit.ts";
import { kbParity } from "../../lib/kb-parity.ts";
import { DATA_FILES } from "../../lib/static-pages.ts";
import { judge, watch, type Status } from "../../lib/status.ts";

const site = (process.env.SITE_URL ?? "https://lucas-sport.radarss.workers.dev").replace(/\/$/, "");
const PAGES = ["/vi", "/en", "/vi/tai-chinh", "/vi/bang-diem", "/vi/radar-index", "/vi/tim-kiem", "/vi/tin-tuc", "/vi/du-bao", "/vi/kien-thuc", "/en/knowledge", "/sitemap.xml", "/robots.txt"];

const problems: string[] = [];
const get = async (path: string) => {
  const res = await fetch(`${site}${path}`, { headers: { "User-Agent": "lucas-sport-kiem-trang" }, signal: AbortSignal.timeout(30_000) });
  return { status: res.status, text: await res.text() };
};

try {
  const res = await get("/status.json");
  if (res.status !== 200) problems.push(`/status.json trả mã ${res.status}.`);
  else {
    const status = JSON.parse(res.text) as Status;
    problems.push(...judge(status, new Date()));
    // Mô hình lệch thực tế không phải trang hỏng: nêu thành cảnh báo để người xem, không làm đỏ lượt kiểm.
    for (const w of watch(status)) console.log(`::warning::${w}`);
  }
} catch (e) {
  problems.push(`Không đọc được /status.json: ${e instanceof Error ? e.message : String(e)}`);
}
for (const path of PAGES) {
  try {
    const res = await get(path);
    if (res.status !== 200) problems.push(`${path} trả mã ${res.status}.`);
    else if (path === "/sitemap.xml") for (const w of kbParity(res.text)) console.log(`::warning::${w}`); // kho lệch ngôn ngữ là việc của người biên tập, không phải trang hỏng
    else if (path.startsWith("/vi") || path.startsWith("/en")) {
      if (!/<h1[\s>]/.test(res.text)) problems.push(`${path} không có tiêu đề chính.`);
      if (/Application error|Internal Server Error/i.test(res.text)) problems.push(`${path} hiện trang lỗi.`);
    }
  } catch (e) {
    problems.push(`${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// Ô tìm kiếm lấy danh sách từ hai tệp này: hỏng thì trang vẫn mở nhưng tìm gì cũng không ra.
for (const path of DATA_FILES) {
  try {
    const res = await get(path), list = res.status === 200 ? (JSON.parse(res.text) as unknown[]) : [];
    if (list.length < 100) problems.push(`${path} trả mã ${res.status}, ${list.length} mục.`);
  } catch (e) {
    problems.push(`${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

// Bài đang đăng lệch số: việc của ban biên tập, không phải trang hỏng, nên chỉ cảnh báo. Bàn làm việc của CMS hiện cùng danh sách này.
try {
  const res = await get("/kiem-bai.json");
  if (res.status !== 200) problems.push(`/kiem-bai.json trả mã ${res.status}.`);
  else {
    const { articles } = JSON.parse(res.text) as AuditFile;
    for (const a of articles) for (const i of a.issues) console.log(`::warning::Bài ${a.slug}: ${i.where}: ${i.text}`);
    console.log(`Đã kiểm ${articles.length} bài đang đăng, ${articles.filter((a) => a.issues.length > 0).length} bài cần sửa.`);
  }
} catch (e) {
  problems.push(`Không đọc được /kiem-bai.json: ${e instanceof Error ? e.message : String(e)}`);
}

const stateOf = async (path: string) => {
  const res = await fetch(`${site}${path}`, { headers: { "User-Agent": "lucas-sport-kiem-trang" }, signal: AbortSignal.timeout(30_000) });
  await res.arrayBuffer();
  return res.headers.get("x-dem");
};
// Trang dựng sẵn phải phát tĩnh, và mở lại một trang của ban biên tập thì phải lấy từ đệm. Không đạt thì trang vẫn chạy, chỉ tốn hạn của Worker, nên chỉ cảnh báo.
try {
  // Bản mới cần một hai phút mới tới hết các máy chủ của Cloudflare: đo lại vài lần rồi mới kết luận, kẻo lượt đặt trang nào cũng báo nhầm.
  let viaWorker = ["/vi", "/en", "/vi/bang-diem", "/vi/tai-chinh"];
  for (let i = 0; i < 8 && viaWorker.length > 0; i++) {
    if (i > 0) await new Promise((done) => setTimeout(done, 15_000));
    const got = await Promise.all(viaWorker.map(stateOf));
    viaWorker = viaWorker.filter((_, k) => got[k] !== "TINH");
  }
  if (viaWorker.length === 0) console.log("Trang dựng sẵn được phát tĩnh.");
  else console.log(`::warning::${viaWorker.join(", ")} còn đi qua Worker: lượt xem đang tính vào hạn 100.000 lượt mỗi ngày.`);
  const states: (string | null)[] = [];
  for (let i = 0; i < 4; i++) states.push(await stateOf("/vi/kien-thuc"));
  if (states.includes("HIT")) console.log("Lớp đệm hoạt động.");
  else console.log(`::warning::Lớp đệm chưa có tác dụng (${states.map((s) => s ?? "không có").join(", ")}): mỗi lượt xem vẫn phải dựng trang.`);
} catch { /* Lỗi mạng đã được báo ở phần kiểm trang. */ }

if (problems.length === 0) console.log(`Trang thật ổn: ${site}, ${PAGES.length} trang và tình trạng dữ liệu đều đạt.`);
else {
  for (const p of problems) console.error(`::error::${p}`);
  process.exit(1);
}
