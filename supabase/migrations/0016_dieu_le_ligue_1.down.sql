-- Hoàn tác 0016: bỏ điều lệ Ligue 1; câu hỏi chỉ xoá khi chưa có kết cục nào được ghi (lịch sử xác suất là chỉ-thêm).
begin;
delete from public.questions q where q.slug_en like 'ligue-1-2026-27-%' and not exists (select 1 from public.question_outcomes o where o.question_id = q.id);
update public.seasons s set rules = null, rules_source_url = null, rules_verified_at = null
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'ligue-1' and s.label = '2026/27';
commit;
