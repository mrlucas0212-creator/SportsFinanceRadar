-- Hoàn tác 0010. Điểm chấm tính lại được từ dự đoán và kết quả nên xoá bảng không mất gì.
begin;
drop view public.prediction_score_totals;
drop function public.score_predictions();
drop table public.prediction_scores;
commit;
