begin;
drop view public.question_scores;
drop function public.resolve_season_questions(bigint, jsonb);
drop trigger question_outcomes_keep_resolution on public.question_outcomes;
drop trigger questions_keep_resolution on public.questions;
drop function public.keep_resolution();
update public.questions set title_vi = replace(title_vi, 'xuống thẳng từ Bundesliga', 'xuống hạng từ Bundesliga'),
  title_en = replace(title_en, 'Who is relegated directly from the 2026/27 Bundesliga', 'Who is relegated from the 2026/27 Bundesliga') where kind = 'relegation';
alter table public.questions drop constraint questions_resolved_check;
alter table public.questions drop column resolved_at;
commit;
