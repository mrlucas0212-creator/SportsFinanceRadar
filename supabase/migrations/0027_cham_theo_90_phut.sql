-- Chấm dự đoán theo tỉ số sau 90 phút.
-- Dự đoán thắng–hoà–thua là cho 90 phút. Ở giải vô địch, tỉ số cuối chính là tỉ số 90 phút nên không có gì đổi.
-- Ở cúp, `matches.home_score` tính cả hiệp phụ: trận hoà 1–1 rồi thắng 2–1 ở hiệp phụ phải được chấm là hoà.
-- `matches.extra -> 'score_90'` đã được việc nạp ghi từ 0004; ở đây chỉ đổi hàm chấm cho dùng nó khi có.
begin;

create or replace function public.score_predictions() returns int
language plpgsql set search_path = '' as $$
declare
  n int;
begin
  insert into public.prediction_scores (prediction_id, outcome, home_score, away_score, brier, hit)
  select p.id, o.outcome, r.home, r.away,
    round(power(p.p_home - (o.outcome = 'home')::int, 2) + power(coalesce(p.p_draw, 0) - (o.outcome = 'draw')::int, 2)
      + power(p.p_away - (o.outcome = 'away')::int, 2), 6),
    (case o.outcome when 'home' then p.p_home when 'draw' then coalesce(p.p_draw, 0) else p.p_away end)
      >= greatest(p.p_home, coalesce(p.p_draw, 0), p.p_away)
  from public.predictions p
  join public.matches m on m.id = p.match_id and m.status = 'finished' and m.home_score is not null and m.kickoff_at = p.kickoff_at
  cross join lateral (select coalesce((m.extra #>> '{score_90,home}')::int, m.home_score) as home,
                             coalesce((m.extra #>> '{score_90,away}')::int, m.away_score) as away) r
  cross join lateral (select case when r.home > r.away then 'home' when r.home = r.away then 'draw' else 'away' end as outcome) o
  where not exists (select 1 from public.prediction_scores s where s.prediction_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

comment on function public.score_predictions() is 'Chấm dự đoán của các trận đã xong theo tỉ số sau 90 phút (extra.score_90), không có thì theo tỉ số cuối.';

commit;
