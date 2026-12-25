import { IMAGE_BUCKET } from "../rich.ts";

/**
 * Chuẩn bị ảnh ngay trong trình duyệt trước khi gửi đi: xoay đúng chiều, thu còn tối đa 1600 điểm ảnh, đổi sang WebP, thêm bản 800 cho điện thoại.
 * Ảnh được vẽ lại từ đầu nên thông tin ẩn của máy chụp (vị trí, giờ chụp, tên máy) không đi theo.
 */
export type Photo = { file: string; w: number; h: number };
export type Prepared = Photo & { parts: { name: string; blob: Blob }[] };
const MIN_WIDTH = 600;

const draw = (bitmap: ImageBitmap, width: number) => new Promise<Blob>((done, fail) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((bitmap.height * width) / bitmap.width);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // Safari bản cũ không ghi được WebP và lặng lẽ trả PNG rất nặng: khi đó dùng JPEG.
  canvas.toBlob((b) => (b?.type === "image/webp" ? done(b) : canvas.toBlob((j) => (j ? done(j) : fail(new Error("Trình duyệt không nén được ảnh này."))), "image/jpeg", 0.84)), "image/webp", 0.82);
});

export async function preparePhoto(source: File): Promise<Prepared> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(source); } catch { throw new Error("Không đọc được tệp này. Dùng ảnh JPG, PNG hoặc WebP."); }
  if (bitmap.width < MIN_WIDTH) throw new Error(`Ảnh chỉ rộng ${bitmap.width} điểm ảnh; cần từ ${MIN_WIDTH} để không bị mờ.`);
  const large = bitmap.width > 800, w = large ? Math.min(1600, bitmap.width) : bitmap.width, h = Math.round((bitmap.height * w) / bitmap.width);
  const main = await draw(bitmap, w), small = large ? await draw(bitmap, 800) : null;
  // Tên tệp là dấu vân tay của nội dung: tải lại cùng một ảnh thì dùng lại tệp cũ, và tệp đã lên thì không bao giờ đổi.
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await main.arrayBuffer()))].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  const name = (size: 1600 | 800, b: Blob) => `${hash}-${size}.${b.type === "image/webp" ? "webp" : "jpg"}`;
  const file = name(large ? 1600 : 800, main);
  return { file, w, h, parts: [{ name: file, blob: main }, ...(small ? [{ name: name(800, small), blob: small }] : [])] };
}

type Store = { from(bucket: string): { upload(path: string, body: Blob, options: { contentType: string; cacheControl: string }): Promise<{ error: { message: string } | null }> } };
export async function uploadPhoto(store: Store, source: File): Promise<Photo> {
  const { parts, ...photo } = await preparePhoto(source);
  for (const p of parts) {
    const { error } = await store.from(IMAGE_BUCKET).upload(p.name, p.blob, { contentType: p.blob.type, cacheControl: "31536000" });
    if (!error || /already exists|duplicate/i.test(error.message)) continue;
    if (/bucket not found/i.test(error.message)) throw new Error("Kho ảnh chưa được tạo. Chủ dự án cần chạy SQL 0047 trên Supabase.");
    if (/row-level security|unauthorized/i.test(error.message)) throw new Error("Tài khoản này chưa có quyền tải ảnh lên.");
    throw new Error(`Không tải được ảnh: ${error.message}`);
  }
  return photo;
}
