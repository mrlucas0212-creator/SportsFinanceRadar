-- 0047: kho ảnh của bài viết (Supabase Storage, bucket công khai `bai-viet`).
-- Ảnh đã nén và bỏ thông tin ẩn ngay trong trình duyệt của người viết; tên tệp là dấu vân tay của nội dung nên tệp đã lên thì không sửa, không đè.
-- Ban biên tập chỉ được THÊM ảnh. Xoá ảnh làm trong Supabase Dashboard: một ảnh có thể đang được nhiều bài dùng.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bai-viet', 'bai-viet', true, 3145728, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Ban biên tập thêm ảnh bài viết" on storage.objects for insert to authenticated
  with check (bucket_id = 'bai-viet' and name ~ '^[0-9a-f]{32}-(1600|800)\.(webp|jpg)$' and public.staff_role() in ('owner', 'editor', 'writer'));
