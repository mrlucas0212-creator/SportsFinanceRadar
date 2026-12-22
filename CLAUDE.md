# CLAUDE.md: sportlucas

Trang tin tức và blog thể thao, tiếng Việt. Next.js App Router, TypeScript strict, Tailwind CSS 4, Supabase.

## Bố cục

- `app/`: trang (`/`, `/chuyen-muc/[slug]`, `/bai-viet/[slug]`), RSS, sitemap, robots
- `lib/posts.ts`: nơi duy nhất đọc Supabase; thiếu env thì trả bài mẫu của `lib/sample.ts`
- `lib/text.ts`: xử lý chữ thuần, có test
- `supabase/migrations/`: mỗi `NNNN_ten.sql` có `NNNN_ten.down.sql`, kiểm bằng `supabase/tests/run.sh`

## Quy tắc

- Repo **công khai**: không commit khoá, `.env.local`, dữ liệu người dùng. Không dùng khoá `service_role` ở web.
- Mọi bảng bật RLS và cấp quyền rõ ràng; người đọc chỉ thấy bài đã xuất bản và tới giờ đăng.
- Thân bài hiện dạng chữ thuần. Muốn cho HTML thì phải có bộ lọc trước.
- Không bịa tin, tỉ số, trích dẫn; bài mẫu phải ghi rõ là bài mẫu.
- Lỗi Supabase thì ném lỗi, không hiện như "chưa có bài".
- Trước khi đẩy: `npm run lint && npm run typecheck && npm test && npm run build`.
