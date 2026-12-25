-- So phiên bản mô hình đang chạy bóng với bản chính trên cùng trận, từ các dự đoán đã khoá và đã chấm.
-- Chỉ worker đọc: dự đoán của bản bóng không công khai cho tới khi nó lên bản chính.
begin;
create view public.shadow_comparison with (security_invoker = true) as
  select sm.version as shadow_version, count(*)::int as matches,
    round(avg(ps.brier), 6) as brier_primary, round(avg(ss.brier), 6) as brier_shadow,
    -- Dương là bản bóng tốt hơn. Sai số chuẩn của trung bình chênh lệch ghép cặp; rỗng khi mới có một trận.
    round(avg(ps.brier - ss.brier), 6) as shadow_better_by,
    round((stddev_samp(ps.brier - ss.brier) / sqrt(count(*)))::numeric, 6) as standard_error
  from public.predictions s
  join public.model_versions sm on sm.id = s.model_version_id and sm.status = 'shadow'
  join public.prediction_scores ss on ss.prediction_id = s.id
  join public.predictions p on p.match_id = s.match_id and p.source = 'model'
  join public.model_versions pm on pm.id = p.model_version_id and pm.status = 'primary'
  join public.prediction_scores ps on ps.prediction_id = p.id
  group by sm.version;
revoke all on public.shadow_comparison from anon, authenticated, service_role;
grant select on public.shadow_comparison to service_role;
commit;
