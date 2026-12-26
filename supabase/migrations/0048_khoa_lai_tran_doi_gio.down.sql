-- Hoàn tác 0048. Đã có trận khoá hai lần thì bước thêm lại ràng buộc cũ sẽ báo lỗi: đúng ý, vì không được xoá dự đoán nào.
begin;
alter table public.predictions drop constraint predictions_one_per_kickoff;
alter table public.predictions add constraint predictions_match_id_source_model_version_id_key unique nulls not distinct (match_id, source, model_version_id);

create or replace function public.lock_prediction() returns trigger
language plpgsql set search_path = '' as $$
begin
  select m.kickoff_at into new.kickoff_at from public.matches m where m.id = new.match_id and m.status = 'scheduled';
  if new.kickoff_at is null or clock_timestamp() >= new.kickoff_at then
    raise exception 'Trận % không còn nhận dự đoán', new.match_id using errcode = 'check_violation';
  end if;
  new.locked_at := clock_timestamp();
  new.content_hash := encode(sha256(convert_to(concat_ws('|',
    new.match_id, new.source, coalesce(new.model_version_id::text, '-'),
    new.p_home, coalesce(new.p_draw::text, '-'), new.p_away,
    to_char(new.kickoff_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    to_char(new.locked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')), 'UTF8')), 'hex');
  return new;
end $$;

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

drop function public.lock_in_force(timestamptz, timestamptz);
commit;
