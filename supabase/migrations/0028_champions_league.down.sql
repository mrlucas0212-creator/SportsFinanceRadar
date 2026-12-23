-- Hoàn tác 0028: bỏ khai báo Champions League. Chỉ chạy được khi chưa nạp trận hay đội hình nào cho mùa này
-- (khoá ngoại sẽ chặn nếu đã có dữ liệu; khi đó xoá dữ liệu là quyết định của chủ trang, không tự động).
begin;
delete from public.provider_ids where provider = 'football-data-org' and entity_type = 'season' and provider_key = '2001:2026';
delete from public.source_priorities where competition_id in (select id from public.competitions where slug_en = 'champions-league');
delete from public.seasons where competition_id in (select id from public.competitions where slug_en = 'champions-league');
delete from public.competitions where slug_en = 'champions-league';
commit;
