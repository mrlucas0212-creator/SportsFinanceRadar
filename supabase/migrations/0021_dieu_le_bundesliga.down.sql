-- Hoàn tác 0021: bỏ điều lệ Bundesliga; câu hỏi chỉ xoá khi chưa có kết cục nào được ghi.
begin;
delete from public.questions q where q.slug_en like 'bundesliga-2026-27-%'
  and not exists (select 1 from public.question_outcomes o where o.question_id = q.id);
update public.seasons s set rules = null, rules_source_url = null, rules_verified_at = null
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'bundesliga' and s.label = '2026/27';
commit;
