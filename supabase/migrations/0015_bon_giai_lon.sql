-- Bốn giải lớn còn lại của châu Âu từ football-data.org: La Liga, Serie A, Bundesliga, Ligue 1, mùa 2026/27.
-- Chỉ khai báo giải, mùa và mã mùa của nguồn; đội, cầu thủ và trận do worker nạp.
-- `seasons.rules` để trống: điều lệ từng giải chưa được đọc từ nguồn chính thức, nên chưa có dự báo cả mùa cho bốn giải này.
-- Trong lúc đó bảng xếp hạng dùng điểm, hiệu số, bàn thắng và trang ghi rõ như vậy.
begin;

with leagues (slug, name, country, source_key, starts, ends) as (values
  ('la-liga', 'La Liga', 'ES', '2014:2026', date '2026-08-15', date '2027-05-30'),
  ('serie-a', 'Serie A', 'IT', '2019:2026', date '2026-08-22', date '2027-05-30'),
  ('bundesliga', 'Bundesliga', 'DE', '2002:2026', date '2026-08-28', date '2027-05-22'),
  ('ligue-1', 'Ligue 1', 'FR', '2015:2026', date '2026-08-21', date '2027-05-29')
), added as (
  insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, country_code, tier, format, is_focus)
    select s.id, l.slug, l.slug, l.name, l.name, l.country, 1, 'league', true from leagues l, public.sports s where s.slug = 'football'
    on conflict do nothing returning id, slug_en
), seasons as (
  insert into public.seasons (competition_id, label, start_date, end_date)
    select a.id, '2026/27', l.starts, l.ends from added a join leagues l on l.slug = a.slug_en returning id, competition_id
), priorities as (
  insert into public.source_priorities (competition_id, source_key, priority) select id, 'football-data-org', 1 from added
)
insert into public.provider_ids (entity_type, entity_id, provider, provider_key)
  select 'season', s.id, 'football-data-org', l.source_key
  from seasons s join added a on a.id = s.competition_id join leagues l on l.slug = a.slug_en;

commit;
