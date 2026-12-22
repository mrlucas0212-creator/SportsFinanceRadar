-- Hoàn tác 0008: bỏ hàm ghi mô phỏng và luật giải. Câu hỏi chỉ xoá khi chưa có đáp án nào; lịch sử xác suất là bảng chỉ-thêm nên được giữ.
begin;
drop function public.record_season_forecast(bigint, bigint, bigint, int, text, jsonb);
delete from public.questions q where q.slug_en like 'premier-league-2026-27-%' and not exists (select 1 from public.question_outcomes o where o.question_id = q.id);
update public.seasons s set rules = null, rules_source_url = null, rules_verified_at = null
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'premier-league' and s.label = '2026/27';
commit;
