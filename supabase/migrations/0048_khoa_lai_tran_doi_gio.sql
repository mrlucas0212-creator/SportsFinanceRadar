-- Trận dời ngày thì được khoá lại; trận chỉ xê dịch vài giờ thì bản đã khoá vẫn được chấm.
-- Trước đây mỗi trận chỉ khoá được một lần, và điểm chỉ chấm khi giờ bóng lăn y nguyên lúc khoá: trận bị hoãn (hay chỉ dời 15 phút)
-- vừa không có dự đoán mới vừa không bao giờ được chấm.
-- Luật: một dự đoán còn hiệu lực khi giờ bóng lăn hiện tại lệch dưới 24 giờ so với giờ lúc khoá. Lệch từ 24 giờ thì bản cũ hết hiệu lực
-- (vẫn nằm nguyên trong bảng và trong sổ cái, không được chấm) và trận được khoá thêm một bản mới. Cơ sở dữ liệu giữ luật, không phải worker.
begin;

alter table public.predictions drop constraint predictions_match_id_source_model_version_id_key;
alter table public.predictions add constraint predictions_one_per_kickoff unique nulls not distinct (match_id, source, model_version_id, kickoff_at);

create function public.lock_in_force(p_locked_for timestamptz, p_kickoff timestamptz) returns boolean
language sql immutable set search_path = '' as $$ select abs(extract(epoch from p_kickoff - p_locked_for)) < 86400 $$;
comment on function public.lock_in_force(timestamptz, timestamptz) is 'Dự đoán khoá cho giờ p_locked_for còn hiệu lực khi trận đá lúc p_kickoff không. Cùng luật với lib/lock-in-force.ts';

create or replace function public.lock_prediction() returns trigger
language plpgsql set search_path = '' as $$
begin
  select m.kickoff_at into new.kickoff_at from public.matches m where m.id = new.match_id and m.status = 'scheduled';
  if new.kickoff_at is null or clock_timestamp() >= new.kickoff_at then
    raise exception 'Trận % không còn nhận dự đoán', new.match_id using errcode = 'check_violation';
  end if;
  -- Hai lượt khoá cùng một trận thì lần lượt, để lượt sau thấy bản của lượt trước.
  perform pg_advisory_xact_lock(hashtextextended('khoa-du-doan:' || new.match_id, 0));
  if exists (select 1 from public.predictions p where p.match_id = new.match_id and p.source = new.source
             and p.model_version_id is not distinct from new.model_version_id and public.lock_in_force(p.kickoff_at, new.kickoff_at)) then
    raise exception 'Trận % đã có dự đoán còn hiệu lực', new.match_id using errcode = 'unique_violation';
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
  -- Khoá trước giờ bóng lăn thật, và còn hiệu lực với giờ đó.
  join public.matches m on m.id = p.match_id and m.status = 'finished' and m.home_score is not null
    and p.locked_at < m.kickoff_at and public.lock_in_force(p.kickoff_at, m.kickoff_at)
  cross join lateral (select coalesce((m.extra #>> '{score_90,home}')::int, m.home_score) as home,
                             coalesce((m.extra #>> '{score_90,away}')::int, m.away_score) as away) r
  cross join lateral (select case when r.home > r.away then 'home' when r.home = r.away then 'draw' else 'away' end as outcome) o
  where not exists (select 1 from public.prediction_scores s where s.prediction_id = p.id)
    -- Trận dời nhiều lần có thể có hai bản cùng còn hiệu lực: chỉ chấm bản khoá sau.
    and not exists (select 1 from public.predictions q where q.match_id = p.match_id and q.source = p.source
      and q.model_version_id is not distinct from p.model_version_id and q.id > p.id
      and q.locked_at < m.kickoff_at and public.lock_in_force(q.kickoff_at, m.kickoff_at));
  get diagnostics n = row_count;
  return n;
end $$;

commit;
