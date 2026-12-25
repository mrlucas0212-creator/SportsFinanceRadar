import { emptyDraft, type Draft } from "./article.ts";

/** Bản đang gõ, giữ trên máy của người viết cho tới khi lưu được. Chỉ trang quản trị dùng; đăng xuất thì xoá hết. */
const PREFIX = "sfr-admin:nhap:";
type Backup = { at: string; draft: Draft };
export const backupKey = (id: number | null, lang: string) => `${PREFIX}${id ?? `moi-${lang}`}`;

/** Bản còn sót lại, nếu khác bản đang mở. Trình duyệt chặn bộ nhớ hay dữ liệu hỏng thì coi như không có. */
export function readBackup(key: string, current: Draft): Backup | null {
  try {
    const b = JSON.parse(localStorage.getItem(key) ?? "null") as Backup | null;
    if (!b || typeof b.at !== "string" || !Array.isArray(b.draft?.sections)) return null;
    b.draft = { ...emptyDraft(), ...b.draft }; // bản sao lưu từ trước khi biểu mẫu có thêm ô mới
    return JSON.stringify({ ...b.draft, id: null, translation_group: null }) === JSON.stringify({ ...current, id: null, translation_group: null }) ? null : b;
  } catch {
    return null;
  }
}
export function writeBackup(key: string, draft: Draft): void {
  try { localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), draft } satisfies Backup)); } catch { /* bộ nhớ đầy hoặc bị chặn: vẫn còn cảnh báo khi đóng thẻ */ }
}
export function dropBackup(key: string): void {
  try { localStorage.removeItem(key); } catch { /* như trên */ }
}
export function dropAllBackups(): void {
  try { for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key); } catch { /* như trên */ }
}
