-- Chỉ gỡ quyền tải lên. Bucket và ảnh ở lại vì bài đã đăng còn dùng; muốn xoá hẳn thì làm trong Supabase Dashboard.
drop policy if exists "Ban biên tập thêm ảnh bài viết" on storage.objects;
