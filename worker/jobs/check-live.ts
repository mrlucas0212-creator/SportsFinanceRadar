// Kiểm trang thật từ bên ngoài: tình trạng dữ liệu còn tươi và các trang chính mở được. Có vấn đề thì thoát mã 1 để GitHub báo đỏ và gửi thư.
import type { AuditFile } from "../../lib/article-audit.ts";
import { kbParity } from "../../lib/kb-parity.ts";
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

// Lớp đệm ở máy chủ biên: mở lại cùng một trang thì phải lấy từ đệm. Không lấy được thì trang vẫn chạy, chỉ chậm hơn, nên chỉ cảnh báo.
try {
  const states: (string | null)[] = [];
  for (let i = 0; i < 4; i++) {
    const res = await fetch(`${site}/vi/bang-diem`, { headers: { "User-Agent": "lucas-sport-kiem-trang" }, signal: AbortSignal.timeout(30_000) });
    states.push(res.headers.get("x-dem"));
    await res.arrayBuffer();
  }
  if (states.includes("HIT")) console.log("Lớp đệm hoạt động.");
  else console.log(`::warning::Lớp đệm chưa có tác dụng (${states.map((s) => s ?? "không có").join(", ")}): mỗi lượt xem vẫn phải dựng trang.`);
} catch { /* Lỗi mạng đã được báo ở phần kiểm trang. */ }

if (problems.length === 0) console.log(`Trang thật ổn: ${site}, ${PAGES.length} trang và tình trạng dữ liệu đều đạt.`);
else {
  for (const p of problems) console.error(`::error::${p}`);
  process.exit(1);
}
