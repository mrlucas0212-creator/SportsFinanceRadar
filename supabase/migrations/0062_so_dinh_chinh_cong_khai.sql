-- Sổ đính chính dữ liệu trận (match_revisions, 0041 và 0061) mở cho mọi người đọc: mỗi lần nguồn sửa kết quả, dời giờ một trận đã có
-- dự đoán khoá, hoặc trang từ chối một lượt dữ liệu sai. Bảng chỉ chứa điều vốn đã công khai (trạng thái, tỉ số, giờ đá). Vẫn chỉ trigger ghi.
begin;
grant select on public.match_revisions to anon, authenticated;
create policy match_revisions_read on public.match_revisions for select to anon, authenticated using (true);
commit;
