-- Bốn giải vô địch quốc gia nữa từ football-data.org (gói miễn phí): Championship, Eredivisie, Primeira Liga, Brasileirão.
-- Chỉ số liệu: worker nạp lịch, kết quả, đội hình (`ingest_only`); không khoá dự đoán, không mô phỏng.
-- `seasons.rules` để trống: điều lệ chưa được đọc từ nguồn chính thức; bảng xếp hạng dùng điểm, hiệu số, bàn thắng và trang ghi rõ như vậy.
-- `is_focus = false`: không phải giải trọng tâm, không lên thanh điều hướng chính.
begin;

with leagues (slug, name, country, tier, source_key, label, starts, ends) as (values
  ('championship', 'Championship', 'GB', 2, '2016:2026', '2026/27', date '2026-08-14', date '2027-05-01'),
  ('eredivisie', 'Eredivisie', 'NL', 1, '2003:2026', '2026/27', date '2026-08-07', date '2027-05-23'),
  ('primeira-liga', 'Primeira Liga', 'PT', 1, '2017:2026', '2026/27', date '2026-08-08', date '2027-05-16'),
  ('brasileirao', 'Brasileirão', 'BR', 1, '2013:2026', '2026', date '2026-01-28', date '2026-12-02')
), added as (
  insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, country_code, tier, format, is_focus)
    select s.id, l.slug, l.slug, l.name, l.name, l.country, l.tier, 'league', false from leagues l, public.sports s where s.slug = 'football'
    on conflict do nothing returning id, slug_en
), seasons as (
  insert into public.seasons (competition_id, label, start_date, end_date)
    select a.id, l.label, l.starts, l.ends from added a join leagues l on l.slug = a.slug_en returning id, competition_id
), priorities as (
  insert into public.source_priorities (competition_id, source_key, priority) select id, 'football-data-org', 1 from added
)
insert into public.provider_ids (entity_type, entity_id, provider, provider_key)
  select 'season', s.id, 'football-data-org', l.source_key
  from seasons s join added a on a.id = s.competition_id join leagues l on l.slug = a.slug_en;

commit;
