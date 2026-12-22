-- Hoàn tác 0013. Tóm tắt tính lại được từ cùng hạt giống nên xoá bảng không mất gì.
begin;
drop function public.record_simulation_summary(bigint, bigint, text, jsonb, jsonb);
drop table public.simulation_summaries;
commit;
