import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
if (Boolean(url) !== Boolean(key)) throw new Error("Cần đặt cả SUPABASE_URL và SUPABASE_ANON_KEY, hoặc bỏ trống cả hai.");

/** null = chưa nối Supabase, trang chạy bằng dữ liệu mẫu. */
export const db = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

export function fail(what: string, message: string): never {
  // Ném lỗi để trang trả 5xx (hoặc giữ bản cache cũ), không hiện nhầm "chưa có dữ liệu".
  throw new Error(`Supabase: không đọc được ${what}: ${message}`);
}
