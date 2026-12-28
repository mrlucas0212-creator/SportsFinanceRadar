-- Sổ sai số, bước đếm: trong các kết quả Radar AI và bài đọc ngày đã nói là khó xảy ra (dưới 15%), kỳ vọng bao nhiêu lần xảy ra và thật sự bao nhiêu.
-- Tính trên dự đoán đã khoá, theo bản chấm mới nhất (0063). Chỉ dùng nội bộ: việc nạp in ra nhật ký, không lên trang.
begin;
create view public.prediction_surprises with (security_invoker = true) as
  select p.source, count(distinct p.id)::int as matches, count(*)::int as calls,
    round(sum(x.p), 6) as expected, round(sum(x.p * (1 - x.p)), 6) as variance, sum((s.outcome = x.outcome)::int)::int as happened
  from public.prediction_scores_current s
  join public.predictions p on p.id = s.prediction_id
  cross join lateral (values ('home', p.p_home), ('draw', p.p_draw), ('away', p.p_away)) x (outcome, p)
  where x.p < 0.15
  group by p.source;

revoke all on public.prediction_surprises from anon, authenticated, service_role;
grant select on public.prediction_surprises to service_role;
commit;
