-- Champions League 2026/27 từ football-data.org (gói miễn phí): khai báo giải và mùa để worker bắt đầu gom lịch, kết quả, đội hình.
-- Chỉ gom dữ liệu. Trang chưa hiện giải này, mô hình chưa khoá dự đoán cho nó (worker đánh dấu `ingest_only`):
-- mô hình mới được kiểm trên giải vô địch quốc gia, chưa kiểm cho trận giữa các đội khác giải.
-- Không có `rules`: thể thức vòng phân hạng 36 đội chưa được đọc từ điều lệ chính thức.
begin;

insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, country_code, tier, format, is_focus)
  select id, 'champions-league', 'champions-league', 'Champions League', 'Champions League', null, null, 'cup', false
  from public.sports where slug = 'football' on conflict do nothing;
insert into public.seasons (competition_id, label, start_date, end_date)
  select id, '2026/27', '2026-09-08', '2027-06-05' from public.competitions where slug_en = 'champions-league' on conflict do nothing;
insert into public.source_priorities (competition_id, source_key, priority)
  select id, 'football-data-org', 1 from public.competitions where slug_en = 'champions-league' on conflict do nothing;
insert into public.provider_ids (entity_type, entity_id, provider, provider_key)
  select 'season', s.id, 'football-data-org', '2001:2026'
  from public.seasons s join public.competitions c on c.id = s.competition_id
  where c.slug_en = 'champions-league' and s.label = '2026/27' on conflict do nothing;

commit;
