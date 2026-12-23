-- Trận chưa chốt giờ: nguồn trả 00:00 UTC của ngày dự kiến làm giờ tạm. Cột `kickoff_confirmed` ghi lại điều đó để trang
-- chỉ hiện ngày dự kiến và worker không khoá dự đoán theo giờ tạm. Mặc định true: mọi trận đã có giữ nguyên nghĩa cũ,
-- lượt nạp kế tiếp sẽ đặt lại cho đúng.
begin;

alter table public.matches add column kickoff_confirmed boolean not null default true;
alter table public.match_reports add column kickoff_confirmed boolean not null default true;
comment on column public.matches.kickoff_confirmed is 'false: kickoff_at chỉ là ngày dự kiến, giờ chưa được ban tổ chức chốt';

-- Chốt chặn ở tầng dữ liệu: không khoá dự đoán khi giờ bóng lăn chưa chốt (dự đoán gắn với kickoff_at lúc khoá).
create function public.predictions_need_confirmed_kickoff() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.matches m where m.id = new.match_id and not m.kickoff_confirmed) then
    raise exception 'Trận % chưa chốt giờ bóng lăn nên chưa khoá dự đoán', new.match_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger predictions_confirmed_kickoff before insert on public.predictions
  for each row execute function public.predictions_need_confirmed_kickoff();

create or replace function public.ingest_match(p_source text, p jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_season bigint; v_home bigint; v_away bigint; v_match bigint; v_competition bigint;
  v_kickoff timestamptz := (p ->> 'kickoff_at')::timestamptz;
  v_confirmed boolean := coalesce((p ->> 'kickoff_confirmed')::boolean, true);
  v_season_key text := (p #>> '{competition,key}') || ':' || (p ->> 'season_key');
  best public.match_reports;
begin
  select entity_id into v_season from public.provider_ids where provider = p_source and entity_type = 'season' and provider_key = v_season_key;
  select entity_id into v_home from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = p #>> '{home,key}';
  select entity_id into v_away from public.provider_ids where provider = p_source and entity_type = 'team' and provider_key = p #>> '{away,key}';
  if v_season is null then
    perform public.queue_review(p_source, 'season', v_season_key, p #>> '{competition,name}', '{}');
  end if;
  if v_home is null then
    perform public.queue_review(p_source, 'team', p #>> '{home,key}', p #>> '{home,name}', jsonb_build_object('season_key', v_season_key));
  end if;
  if v_away is null then
    perform public.queue_review(p_source, 'team', p #>> '{away,key}', p #>> '{away,name}', jsonb_build_object('season_key', v_season_key));
  end if;
  if v_season is null or v_home is null or v_away is null then return 'queued'; end if;

  -- Hai nguồn báo cùng một trận cùng lúc thì lần lượt.
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':', 'match', v_season, v_home, v_away), 0));
  select entity_id into v_match from public.provider_ids where provider = p_source and entity_type = 'match' and provider_key = p ->> 'provider_key';
  if v_match is null then
    -- Nguồn khác đã có trận này? Cùng mùa, cùng sân nhà–khách, lệch không quá 3 ngày, và nguồn này chưa gắn với nó.
    select m.id into v_match from public.matches m
      where m.season_id = v_season and m.home_team_id = v_home and m.away_team_id = v_away
        and m.kickoff_at between v_kickoff - interval '3 days' and v_kickoff + interval '3 days'
        and not exists (select 1 from public.provider_ids i where i.entity_type = 'match' and i.entity_id = m.id and i.provider = p_source)
      order by abs(extract(epoch from m.kickoff_at - v_kickoff)) limit 1;
    if v_match is null then
      insert into public.matches (season_id, round, home_team_id, away_team_id, kickoff_at, kickoff_confirmed, slug_vi, slug_en)
      select v_season, p ->> 'round', v_home, v_away, v_kickoff, v_confirmed,
        concat_ws('-', h.slug_vi, a.slug_vi, to_char(v_kickoff at time zone 'UTC', 'YYYY-MM-DD')),
        concat_ws('-', h.slug_en, 'vs', a.slug_en, to_char(v_kickoff at time zone 'UTC', 'YYYY-MM-DD'))
      from public.teams h, public.teams a where h.id = v_home and a.id = v_away
      returning id into v_match;
    end if;
    insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('match', v_match, p_source, p ->> 'provider_key');
  end if;

  insert into public.match_reports as r (match_id, source_key, kickoff_at, kickoff_confirmed, status, minute, round, home_score, away_score, score_90)
  values (v_match, p_source, v_kickoff, v_confirmed, p ->> 'status', (p ->> 'minute')::int, p ->> 'round',
    (p #>> '{score,home}')::int, (p #>> '{score,away}')::int, nullif(p -> 'score_90', 'null'))
  on conflict (match_id, source_key) do update set
    kickoff_at = excluded.kickoff_at, kickoff_confirmed = excluded.kickoff_confirmed, status = excluded.status, minute = excluded.minute, round = excluded.round,
    home_score = excluded.home_score, away_score = excluded.away_score, score_90 = excluded.score_90, reported_at = now();

  select competition_id into v_competition from public.seasons where id = v_season;
  select r.* into best from public.match_reports r
    left join public.source_priorities s on s.source_key = r.source_key and s.competition_id = v_competition
    where r.match_id = v_match order by s.priority nulls last, r.source_key limit 1;
  update public.matches m set kickoff_at = best.kickoff_at, kickoff_confirmed = best.kickoff_confirmed, status = best.status, minute = best.minute, round = best.round,
      home_score = best.home_score, away_score = best.away_score,
      extra = case when best.score_90 is null then m.extra - 'score_90' else m.extra || jsonb_build_object('score_90', best.score_90) end
    where m.id = v_match and (m.kickoff_at, m.kickoff_confirmed, m.status, m.minute, m.round, m.home_score, m.away_score, m.extra -> 'score_90')
      is distinct from (best.kickoff_at, best.kickoff_confirmed, best.status, best.minute, best.round, best.home_score, best.away_score, best.score_90);

  -- Hai nguồn cùng nói đã kết thúc mà khác tỉ số: để người xem. Khớp lại thì tự đóng.
  if exists (select 1 from public.match_reports r where r.match_id = v_match and r.status = 'finished' and best.status = 'finished'
             and (r.home_score, r.away_score) is distinct from (best.home_score, best.away_score)) then
    perform public.queue_review(best.source_key, 'match_conflict', v_match::text, null,
      (select jsonb_object_agg(r.source_key, r.home_score || '-' || r.away_score) from public.match_reports r
        where r.match_id = v_match and r.status = 'finished'));
  else
    update public.entity_review_queue set status = 'resolved'
      where entity_type = 'match_conflict' and provider_key = v_match::text and status = 'open';
  end if;
  return 'saved';
end $function$;

commit;
