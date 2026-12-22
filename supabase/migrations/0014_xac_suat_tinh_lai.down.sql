-- Hoàn tác 0014. Xác suất tính lại dựng lại được từ kết quả và tham số mô hình nên xoá bảng không mất gì.
begin;
drop function public.record_match_expectations(bigint, jsonb);
drop table public.match_expectations;
commit;
