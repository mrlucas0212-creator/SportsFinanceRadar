-- Hoàn tác 0027: hàm chấm quay về dùng tỉ số cuối.
begin;
create or replace function public.score_predictions() returns int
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
  join public.matches m on m.id = p.match_id and m.status = 'finished' and m.home_score is not null and m.kickoff_at = p.kickoff_at
  cross join lateral (select case when m.home_score > m.away_score then 'home' when m.home_score = m.away_score then 'draw' else 'away' end as outcome) o
  where not exists (select 1 from public.prediction_scores s where s.prediction_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;
comment on function public.score_predictions() is null;
commit;
