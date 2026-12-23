begin;
delete from public.questions q where q.slug_en like 'champions-league-2026-27-%';
update public.seasons s set rules = jsonb_set(s.rules, '{slots}', '[]')
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'champions-league' and s.label = '2026/27' and s.rules is not null;
alter table public.questions
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold'));
commit;
