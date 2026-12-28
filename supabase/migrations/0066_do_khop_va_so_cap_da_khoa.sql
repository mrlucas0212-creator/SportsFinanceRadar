-- Hai khung nhìn cho trang Bảng điểm, tính trên dự đoán ĐÃ KHOÁ (không phải phép tính lại sau), theo bản chấm mới nhất (0063).
-- Chạy bằng quyền người đọc, nên chỉ tính trên các dòng họ được xem.
-- 1. prediction_calibration: mọi xác suất đã nói (thắng, hoà, thua của từng trận) gom theo khoảng 20 điểm phần trăm, so với tần suất thật.
-- 2. prediction_duel: Radar AI so với bài đọc ngày trên cùng trận; chênh lệch Brier ghép cặp và sai số chuẩn của nó.
begin;
create view public.prediction_calibration with (security_invoker = true) as
  select p.source, least(floor(x.p * 5), 4)::int as bin, count(*)::int as calls,
    round(sum(x.p), 6) as said_sum, sum((s.outcome = x.outcome)::int)::int as happened
  from public.prediction_scores_current s
  join public.predictions p on p.id = s.prediction_id
  cross join lateral (values ('home', p.p_home), ('draw', p.p_draw), ('away', p.p_away)) x (outcome, p)
  where x.p is not null
  group by p.source, least(floor(x.p * 5), 4);

create view public.prediction_duel with (security_invoker = true) as
  select count(*)::int as matches, round(avg(a.brier), 6) as brier_model, round(avg(b.brier), 6) as brier_mystic,
    round(avg(b.brier - a.brier), 6) as model_better_by,
    round((stddev_samp(b.brier - a.brier) / sqrt(count(*)))::numeric, 6) as standard_error
  from public.predictions pa
  join public.prediction_scores_current a on a.prediction_id = pa.id
  join public.predictions pb on pb.match_id = pa.match_id and pb.source = 'mystic'
  join public.prediction_scores_current b on b.prediction_id = pb.id
  where pa.source = 'model';

revoke all on public.prediction_calibration, public.prediction_duel from anon, authenticated, service_role;
grant select on public.prediction_calibration, public.prediction_duel to anon, authenticated, service_role;
commit;
