# sportlucas

Nền tảng thể thao song ngữ VI/EN: Next.js (App Router) + TypeScript + Tailwind CSS + Supabase.

## Chạy trên máy

Cần Node.js 22 trở lên.

```bash
npm install
npm run dev
```

Mở http://localhost:3000. Chưa nối Supabase thì trang hiện bài mẫu và chặn Google index.

## Nối Supabase

1. Tạo dự án trên Supabase, mở SQL Editor, chạy lần lượt các tệp trong `supabase/migrations/` theo số thứ tự (bỏ qua tệp `.down.sql`).
2. Chép `.env.example` thành `.env.local`, điền `SUPABASE_URL` và `SUPABASE_ANON_KEY` (khoá công khai).
3. Viết bài ở Table Editor, bảng `posts`. Bài hiện khi `status = published` và `published_at` đã qua; trang làm mới sau tối đa 5 phút.

Thân bài (`body`) là chữ thuần: đoạn cách nhau một dòng trống, tiêu đề mục bắt đầu bằng `## `.
Ảnh bìa (`cover_url`) phải nằm trong bucket công khai của Supabase Storage.

Mỗi tệp có bản hoàn tác `.down.sql`; chạy ngược thứ tự. Lệnh hoàn tác xoá toàn bộ dữ liệu của phần đó.

## Đưa lên mạng

Nhập repo vào Vercel, đặt `NEXT_PUBLIC_SITE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`. Google index bị chặn cho tới khi đặt thêm `SITE_INDEXABLE=true`.

## Kiểm tra

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

Kiểm migration trên một Postgres trống: `./supabase/tests/run.sh` (dùng biến `PGHOST`, `PGUSER`…).
