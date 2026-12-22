-- Hoàn tác 0011. Độ quan trọng tính lại được từ cùng hạt giống nên xoá bảng không mất gì.
begin;
drop function public.record_match_stakes(bigint, bigint, text, jsonb);
drop table public.match_stakes;
commit;
