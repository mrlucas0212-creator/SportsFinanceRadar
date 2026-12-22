export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** Kết quả của mọi engine. `inputs_hash` cho phép chứng minh hai lần chạy dùng cùng đầu vào. */
export type EngineResult<T> = {
  engine: string;
  version: string;
  inputs_hash: string;
  seed: number | null;
  computed_at: string;
  result: T;
};

/** JSON với khoá được sắp xếp: hai object cùng nội dung luôn ra cùng một chuỗi. */
export function canonicalJson(value: Json): string {
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Đầu vào engine có số không hữu hạn");
  if (value === undefined) throw new Error("Đầu vào engine có giá trị undefined");
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key] as Json)}`);
  return `{${entries.join(",")}}`;
}

/** SHA-256 qua Web Crypto, chạy được ở cả Node và trình duyệt. */
export async function hashInputs(inputs: Json): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson(inputs)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Đóng gói kết quả để lưu hoặc hiển thị. `computed_at` do nơi gọi đưa vào vì engine không tự đọc đồng hồ. */
export async function sealResult<T>(
  meta: { engine: string; version: string; seed: number | null; computed_at: string },
  inputs: Json,
  result: T,
): Promise<EngineResult<T>> {
  return { ...meta, inputs_hash: await hashInputs(inputs), result };
}
