-- Điểm chấm của dự đoán đã khoá, gộp theo nguồn, giải và tuần (thứ Hai, giờ UTC). Trang Bảng điểm dùng để tách thành tích theo giải
-- và theo tuần khi đã đủ trận. Chạy bằng quyền người đọc, nên chỉ tính trên các dòng họ được xem; tính theo bản chấm mới nhất (0063).
begin;
create view public.prediction_score_groups with (security_invoker = true) as
  select p.source, c.slug_en as league, date_trunc('week', m.kickoff_at at time zone 'UTC')::date as week,
    count(*)::int as scored, round(sum(s.brier), 6) as brier_sum, sum(s.hit::int)::int as hits
  from public.prediction_scores_current s
  join public.predictions p on p.id = s.prediction_id
  join public.matches m on m.id = p.match_id
  join public.seasons se on se.id = m.season_id
  join public.competitions c on c.id = se.competition_id
  group by p.source, c.slug_en, date_trunc('week', m.kickoff_at at time zone 'UTC');
revoke all on public.prediction_score_groups from anon, authenticated, service_role;
grant select on public.prediction_score_groups to anon, authenticated, service_role;
commit;
