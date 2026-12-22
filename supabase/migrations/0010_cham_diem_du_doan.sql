-- Lưu điểm chấm của từng dự đoán khi trận kết thúc, để cộng dồn được thành bảng điểm mà không phải tính lại ở trang.
begin;

create table public.prediction_scores (
  prediction_id bigint primary key references public.predictions (id),
  outcome text not null check (outcome in ('home', 'draw', 'away')),
  home_score int not null check (home_score >= 0),
  away_score int not null check (away_score >= 0),
  brier numeric(7, 6) not null check (brier between 0 and 2), -- tổng bình phương sai số trên ba kết quả; thấp hơn là tốt hơn
  hit boolean not null, -- kết quả được cho xác suất cao nhất (kể cả đồng hạng) đã xảy ra
  scored_at timestamptz not null default clock_timestamp()
);
alter table public.prediction_scores enable row level security;
-- Ai đọc được dự đoán thì đọc được điểm của nó; dự đoán của mô hình chưa công khai vẫn kín.
create policy prediction_scores_read on public.prediction_scores for select to anon, authenticated
  using (exists (select 1 from public.predictions p where p.id = prediction_id));
revoke all on public.prediction_scores from anon, authenticated;
grant select on public.prediction_scores to anon, authenticated;
grant select, insert on public.prediction_scores to service_role;
revoke update, delete on public.prediction_scores from service_role;
create trigger prediction_scores_append_only before update or delete or truncate on public.prediction_scores
  for each statement execute function public.forbid_change();

-- Chấm mọi dự đoán của trận đã kết thúc mà chưa có điểm; trả số dòng vừa chấm. Gọi lại bao nhiêu lần cũng được.
create function public.score_predictions() returns int
language plpgsql set search_path = '' as $$
declare
  n int;
begin
  insert into public.prediction_scores (prediction_id, outcome, home_score, away_score, brier, hit)
  select p.id, o.outcome, m.home_score, m.away_score,
    round(power(p.p_home - (o.outcome = 'home')::int, 2) + power(coalesce(p.p_draw, 0) - (o.outcome = 'draw')::int, 2)
      + power(p.p_away - (o.outcome = 'away')::int, 2), 6),
    (case o.outcome when 'home' then p.p_home when 'draw' then coalesce(p.p_draw, 0) else p.p_away end)
      >= greatest(p.p_home, coalesce(p.p_draw, 0), p.p_away)
  from public.predictions p
  join public.matches m on m.id = p.match_id and m.status = 'finished' and m.home_score is not null
  cross join lateral (select case when m.home_score > m.away_score then 'home' when m.home_score = m.away_score then 'draw' else 'away' end as outcome) o
  where not exists (select 1 from public.prediction_scores s where s.prediction_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.score_predictions() from public, anon, authenticated;
grant execute on function public.score_predictions() to service_role;

-- Bảng điểm cộng dồn theo nguồn. Chạy bằng quyền của người đọc nên chỉ tính trên các dòng họ được xem.
create view public.prediction_score_totals with (security_invoker = true) as
  select p.source, count(*)::int as scored, round(avg(s.brier), 6) as brier, round(avg(s.hit::int), 6) as hit_rate
  from public.prediction_scores s join public.predictions p on p.id = s.prediction_id
  group by p.source;
grant select on public.prediction_score_totals to anon, authenticated, service_role;

commit;
