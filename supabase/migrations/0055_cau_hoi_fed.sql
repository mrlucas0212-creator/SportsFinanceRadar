-- Câu hỏi "Fed làm gì ở cuộc họp tới": giảm, giữ hay tăng lãi suất mục tiêu so với mức sau cuộc họp trước.
-- Mỗi cuộc họp định kỳ một câu. Xác suất khoá một lần lúc mở (ngay sau khi có kết quả cuộc trước) và không cập nhật.
-- Cơ sở dữ liệu giữ luật: chỉ mở câu cho cuộc họp kế tiếp, trước 0 giờ UTC ngày họp; kết quả tự đọc từ số của Fed New York.
begin;

-- Chuỗi chỉ dùng để chốt câu hỏi, không thành trang riêng: người đọc không thấy.
alter table public.indicators add column listed boolean not null default true;
create or replace function public.is_displayable_indicator(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.indicators i join public.data_sources s on s.key = i.source_key where i.id = p_id and s.may_display and i.listed)
$$;
insert into public.indicators (slug_vi, slug_en, name_vi, name_en, description_vi, description_en, unit, decimals, frequency, transform, source_key, provider_key, listed) values
  ('lai-suat-muc-tieu-fed', 'fed-funds-target', 'Cận trên lãi suất mục tiêu của Fed', 'Upper limit of the Fed target range',
   'Cận trên của khung lãi suất mục tiêu, theo Fed New York.', 'Upper limit of the target range, as published by the New York Fed.',
   '%', 2, 'daily', 'none', 'nyfed', 'effr-target', false);

alter table public.model_versions
  drop constraint model_versions_engine_check,
  add constraint model_versions_engine_check check (engine in ('index', 'match', 'season_sim', 'live', 'threshold', 'fed_meeting'));
alter table public.questions
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold', 'top8', 'top24', 'last16', 'quarter', 'semi', 'final', 'fed_meeting')),
  drop constraint questions_domain_fields,
  add constraint questions_domain_fields check (case domain
    when 'sports' then season_id is not null and indicator_id is null and kind not in ('threshold', 'fed_meeting')
    else season_id is null and kind in ('threshold', 'fed_meeting')
      and num_nulls(indicator_id, closes_at, resolution_rule_vi, resolution_rule_en) = 0 end);

-- Đáp án của câu hỏi Fed: -1 giảm, 0 giữ, 1 tăng.
alter table public.question_outcomes
  add column move smallint check (move in (-1, 0, 1)),
  drop constraint question_outcomes_check,
  add constraint question_outcomes_check check (num_nonnulls(team_id, player_id, threshold, move) = 1),
  drop constraint question_outcomes_unique,
  add constraint question_outcomes_unique unique nulls not distinct (question_id, team_id, player_id, threshold, move);

create or replace function public.keep_resolution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'questions' then
    if old.status = 'resolved' and (new.status, new.resolved_at, new.kind, new.season_id, new.resolved_value, new.resolved_period)
        is distinct from (old.status, old.resolved_at, old.kind, old.season_id, old.resolved_value, old.resolved_period) then
      raise exception 'Câu hỏi % đã đóng, không đổi được', old.id using errcode = 'check_violation';
    end if;
    if old.kind in ('threshold', 'fed_meeting') and (new.kind, new.indicator_id, new.closes_at, new.resolution_rule_vi, new.resolution_rule_en)
        is distinct from (old.kind, old.indicator_id, old.closes_at, old.resolution_rule_vi, old.resolution_rule_en) then
      raise exception 'Câu hỏi % đã mở, không đổi được ngày chốt hay luật', old.id using errcode = 'check_violation';
    end if;
  elsif (new.threshold, new.move) is distinct from (old.threshold, old.move) then
    raise exception 'Mốc của câu hỏi % không đổi được', old.question_id using errcode = 'check_violation';
  elsif old.happened is not null and (new.happened, new.question_id, new.team_id, new.player_id) is distinct from (old.happened, old.question_id, old.team_id, old.player_id) then
    raise exception 'Kết quả của câu hỏi % đã ghi, không đổi được', old.question_id using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- Lịch họp định kỳ (ngày cuối của cuộc họp) và cận trên lãi suất mục tiêu có hiệu lực sau đó. `upper` rỗng tới khi có số.
create table public.fed_meetings (
  meeting date primary key,
  upper numeric check (upper >= 0),
  question_id bigint unique references public.questions (id)
);
alter table public.fed_meetings enable row level security;
revoke all on public.fed_meetings from anon, authenticated, service_role;
grant select, insert, update on public.fed_meetings to service_role;

create function public.keep_fed_meeting() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.upper is not null or (old.question_id is not null and (tg_op = 'DELETE' or (new.meeting, new.question_id) is distinct from (old.meeting, old.question_id))) then
    raise exception 'Cuộc họp % đã có câu hỏi hoặc kết quả, không đổi được', old.meeting using errcode = 'check_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function public.keep_fed_meeting() from public, anon, authenticated;

-- Lịch và mức mục tiêu: federalreserve.gov, đọc ngày 26/12/2026; mức từ 7/2000 khớp số của Fed New York ở mọi ngày.
-- Ngày họp sắp tới là dự kiến tới khi cuộc họp liền trước xác nhận. Trước 12/2008 Fed đặt một mức chứ chưa đặt khung.
insert into public.fed_meetings (meeting, upper) values
  ('1994-02-04', 3.25), ('1994-03-22', 3.5), ('1994-05-17', 4.25), ('1994-07-06', 4.25), ('1994-08-16', 4.75), ('1994-09-27', 4.75),
  ('1994-11-15', 5.5), ('1994-12-20', 5.5), ('1995-02-01', 6.0), ('1995-03-28', 6.0), ('1995-05-23', 6.0), ('1995-07-06', 5.75),
  ('1995-08-22', 5.75), ('1995-09-26', 5.75), ('1995-11-15', 5.75), ('1995-12-19', 5.5), ('1996-01-31', 5.25), ('1996-03-26', 5.25),
  ('1996-05-21', 5.25), ('1996-07-03', 5.25), ('1996-08-20', 5.25), ('1996-09-24', 5.25), ('1996-11-13', 5.25), ('1996-12-17', 5.25),
  ('1997-02-05', 5.25), ('1997-03-25', 5.5), ('1997-05-20', 5.5), ('1997-07-02', 5.5), ('1997-08-19', 5.5), ('1997-09-30', 5.5),
  ('1997-11-12', 5.5), ('1997-12-16', 5.5), ('1998-02-04', 5.5), ('1998-03-31', 5.5), ('1998-05-19', 5.5), ('1998-07-01', 5.5),
  ('1998-08-18', 5.5), ('1998-09-29', 5.25), ('1998-11-17', 4.75), ('1998-12-22', 4.75), ('1999-02-03', 4.75), ('1999-03-30', 4.75),
  ('1999-05-18', 4.75), ('1999-06-30', 5.0), ('1999-08-24', 5.25), ('1999-10-05', 5.25), ('1999-11-16', 5.5), ('1999-12-21', 5.5),
  ('2000-02-02', 5.75), ('2000-03-21', 6.0), ('2000-05-16', 6.5), ('2000-06-28', 6.5), ('2000-08-22', 6.5), ('2000-10-03', 6.5),
  ('2000-11-15', 6.5), ('2000-12-19', 6.5), ('2001-01-31', 5.5), ('2001-03-20', 5.0), ('2001-05-15', 4.0), ('2001-06-27', 3.75),
  ('2001-08-21', 3.5), ('2001-10-02', 2.5), ('2001-11-06', 2.0), ('2001-12-11', 1.75), ('2002-01-30', 1.75), ('2002-03-19', 1.75),
  ('2002-05-07', 1.75), ('2002-06-26', 1.75), ('2002-08-13', 1.75), ('2002-09-24', 1.75), ('2002-11-06', 1.25), ('2002-12-10', 1.25),
  ('2003-01-29', 1.25), ('2003-03-18', 1.25), ('2003-05-06', 1.25), ('2003-06-25', 1.0), ('2003-08-12', 1.0), ('2003-09-16', 1.0),
  ('2003-10-28', 1.0), ('2003-12-09', 1.0), ('2004-01-28', 1.0), ('2004-03-16', 1.0), ('2004-05-04', 1.0), ('2004-06-30', 1.25),
  ('2004-08-10', 1.5), ('2004-09-21', 1.75), ('2004-11-10', 2.0), ('2004-12-14', 2.25), ('2005-02-02', 2.5), ('2005-03-22', 2.75),
  ('2005-05-03', 3.0), ('2005-06-30', 3.25), ('2005-08-09', 3.5), ('2005-09-20', 3.75), ('2005-11-01', 4.0), ('2005-12-13', 4.25),
  ('2006-01-31', 4.5), ('2006-03-28', 4.75), ('2006-05-10', 5.0), ('2006-06-29', 5.25), ('2006-08-08', 5.25), ('2006-09-20', 5.25),
  ('2006-10-25', 5.25), ('2006-12-12', 5.25), ('2007-01-31', 5.25), ('2007-03-21', 5.25), ('2007-05-09', 5.25), ('2007-06-28', 5.25),
  ('2007-08-07', 5.25), ('2007-09-18', 4.75), ('2007-10-31', 4.5), ('2007-12-11', 4.25), ('2008-01-30', 3.0), ('2008-03-18', 2.25),
  ('2008-04-30', 2.0), ('2008-06-25', 2.0), ('2008-08-05', 2.0), ('2008-09-16', 2.0), ('2008-10-29', 1.0), ('2008-12-16', 0.25),
  ('2009-01-28', 0.25), ('2009-03-18', 0.25), ('2009-04-29', 0.25), ('2009-06-24', 0.25), ('2009-08-12', 0.25), ('2009-09-23', 0.25),
  ('2009-11-04', 0.25), ('2009-12-16', 0.25), ('2010-01-27', 0.25), ('2010-03-16', 0.25), ('2010-04-28', 0.25), ('2010-06-23', 0.25),
  ('2010-08-10', 0.25), ('2010-09-21', 0.25), ('2010-11-03', 0.25), ('2010-12-14', 0.25), ('2011-01-26', 0.25), ('2011-03-15', 0.25),
  ('2011-04-27', 0.25), ('2011-06-22', 0.25), ('2011-08-09', 0.25), ('2011-09-21', 0.25), ('2011-11-02', 0.25), ('2011-12-13', 0.25),
  ('2012-01-25', 0.25), ('2012-03-13', 0.25), ('2012-04-25', 0.25), ('2012-06-20', 0.25), ('2012-08-01', 0.25), ('2012-09-13', 0.25),
  ('2012-10-24', 0.25), ('2012-12-12', 0.25), ('2013-01-30', 0.25), ('2013-03-20', 0.25), ('2013-05-01', 0.25), ('2013-06-19', 0.25),
  ('2013-07-31', 0.25), ('2013-09-18', 0.25), ('2013-10-30', 0.25), ('2013-12-18', 0.25), ('2014-01-29', 0.25), ('2014-03-19', 0.25),
  ('2014-04-30', 0.25), ('2014-06-18', 0.25), ('2014-07-30', 0.25), ('2014-09-17', 0.25), ('2014-10-29', 0.25), ('2014-12-17', 0.25),
  ('2015-01-28', 0.25), ('2015-03-18', 0.25), ('2015-04-29', 0.25), ('2015-06-17', 0.25), ('2015-07-29', 0.25), ('2015-09-17', 0.25),
  ('2015-10-28', 0.25), ('2015-12-16', 0.5), ('2016-01-27', 0.5), ('2016-03-16', 0.5), ('2016-04-27', 0.5), ('2016-06-15', 0.5),
  ('2016-07-27', 0.5), ('2016-09-21', 0.5), ('2016-11-02', 0.5), ('2016-12-14', 0.75), ('2017-02-01', 0.75), ('2017-03-15', 1.0),
  ('2017-05-03', 1.0), ('2017-06-14', 1.25), ('2017-07-26', 1.25), ('2017-09-20', 1.25), ('2017-11-01', 1.25), ('2017-12-13', 1.5),
  ('2018-01-31', 1.5), ('2018-03-21', 1.75), ('2018-05-02', 1.75), ('2018-06-13', 2.0), ('2018-08-01', 2.0), ('2018-09-26', 2.25),
  ('2018-11-08', 2.25), ('2018-12-19', 2.5), ('2019-01-30', 2.5), ('2019-03-20', 2.5), ('2019-05-01', 2.5), ('2019-06-19', 2.5),
  ('2019-07-31', 2.25), ('2019-09-18', 2.0), ('2019-10-30', 1.75), ('2019-12-11', 1.75), ('2020-01-29', 1.75), ('2020-03-18', 0.25),
  ('2020-04-29', 0.25), ('2020-06-10', 0.25), ('2020-07-29', 0.25), ('2020-09-16', 0.25), ('2020-11-05', 0.25), ('2020-12-16', 0.25),
  ('2021-01-27', 0.25), ('2021-03-17', 0.25), ('2021-04-28', 0.25), ('2021-06-16', 0.25), ('2021-07-28', 0.25), ('2021-09-22', 0.25),
  ('2021-11-03', 0.25), ('2021-12-15', 0.25), ('2022-01-26', 0.25), ('2022-03-16', 0.5), ('2022-05-04', 1.0), ('2022-06-15', 1.75),
  ('2022-07-27', 2.5), ('2022-09-21', 3.25), ('2022-11-02', 4.0), ('2022-12-14', 4.5), ('2023-02-01', 4.75), ('2023-03-22', 5.0),
  ('2023-05-03', 5.25), ('2023-06-14', 5.25), ('2023-07-26', 5.5), ('2023-09-20', 5.5), ('2023-11-01', 5.5), ('2023-12-13', 5.5),
  ('2024-01-31', 5.5), ('2024-03-20', 5.5), ('2024-05-01', 5.5), ('2024-06-12', 5.5), ('2024-07-31', 5.5), ('2024-09-18', 5.0),
  ('2024-11-07', 4.75), ('2024-12-18', 4.5), ('2025-01-29', 4.5), ('2025-03-19', 4.5), ('2025-05-07', 4.5), ('2025-06-18', 4.5),
  ('2025-07-30', 4.5), ('2025-09-17', 4.25), ('2025-10-29', 4.0), ('2025-12-10', 3.75), ('2026-01-28', 3.75), ('2026-03-18', 3.75),
  ('2026-04-29', 3.75), ('2026-06-17', 3.75), ('2026-07-29', 3.75), ('2026-09-16', 4.0), ('2026-10-28', 4.0), ('2026-12-09', 4.25),
  ('2027-01-27', null), ('2027-03-17', null), ('2027-04-28', null), ('2027-06-09', null), ('2027-07-28', null), ('2027-09-15', null),
  ('2027-11-17', null), ('2028-01-26', null);
create trigger fed_meetings_keep before update or delete on public.fed_meetings for each row execute function public.keep_fed_meeting();

-- Mở câu hỏi cho cuộc họp kế tiếp và khoá xác suất trong một giao dịch. Cuộc đó đã có câu hỏi thì trả null.
-- p.rows: [{"move": -1, "p": 0.2, "baseline": 0.1}, {"move": 0, ...}, {"move": 1, ...}]
create function public.open_fed_question(p jsonb) returns bigint language plpgsql set search_path = '' as $$
declare
  m public.fed_meetings; v_before public.fed_meetings; v_rate bigint; v_period date; v_value numeric; v_id bigint; v_now timestamptz := clock_timestamp();
begin
  select * into m from public.fed_meetings where upper is null order by meeting limit 1 for update;
  if m.meeting is distinct from (p ->> 'meeting')::date then raise exception 'Chỉ mở câu hỏi cho cuộc họp kế tiếp (%)', m.meeting using errcode = 'check_violation'; end if;
  if m.question_id is not null then return null; end if;
  if v_now >= m.meeting::timestamp at time zone 'UTC' then raise exception 'Cuộc họp % đã tới, không khoá được nữa', m.meeting using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.model_versions v where v.id = (p ->> 'model_version_id')::bigint and v.engine = 'fed_meeting') then raise exception 'Phiên bản % không phải của engine cuộc họp Fed', p ->> 'model_version_id' using errcode = 'check_violation'; end if;
  select * into v_before from public.fed_meetings where meeting < m.meeting order by meeting desc limit 1;
  select c.period, c.value into v_period, v_value from public.current_observations c join public.indicators i on i.id = c.indicator_id
    where i.source_key = 'nyfed' and i.provider_key = 'effr-target' order by c.period desc limit 1;
  if v_period is null or v_period <= v_before.meeting or v_value <> v_before.upper then
    raise exception 'Mức mục tiêu mới nhất (% ngày %) khác mức sau cuộc họp trước (%)', v_value, v_period, v_before.upper using errcode = 'check_violation';
  end if;
  if (select array_agg((x ->> 'move')::int order by (x ->> 'move')::int) from jsonb_array_elements(p -> 'rows') x) is distinct from array[-1, 0, 1]
     or (select abs(sum((x ->> 'p')::numeric) - 1) > 0.00001 or abs(sum((x ->> 'baseline')::numeric) - 1) > 0.00001 or count(x ->> 'p') <> 3 or count(x ->> 'baseline') <> 3
         or bool_or((x ->> 'baseline')::numeric not between 0 and 1) from jsonb_array_elements(p -> 'rows') x) then
    raise exception 'Phải có đủ giảm, giữ, tăng kèm mốc so sánh, mỗi bên cộng lại bằng 1' using errcode = 'check_violation';
  end if;
  select id into strict v_rate from public.indicators where source_key = 'nyfed' and provider_key = 'effr';
  insert into public.questions (kind, domain, slug_vi, slug_en, title_vi, title_en, indicator_id, closes_at, resolution_rule_vi, resolution_rule_en)
    values ('fed_meeting', 'finance', p ->> 'slug_vi', p ->> 'slug_en', p ->> 'title_vi', p ->> 'title_en', v_rate, m.meeting::timestamp at time zone 'UTC', p ->> 'rule_vi', p ->> 'rule_en')
    returning id into v_id;
  insert into public.question_outcomes (question_id, move) select v_id, (x ->> 'move')::smallint from jsonb_array_elements(p -> 'rows') x;
  insert into public.probability_history (outcome_id, model_version_id, as_of, probability, cause)
    select o.id, (p ->> 'model_version_id')::bigint, v_now, (x ->> 'p')::numeric, jsonb_build_object('baseline', (x ->> 'baseline')::numeric, 'upper', v_before.upper)
    from jsonb_array_elements(p -> 'rows') x join public.question_outcomes o on o.question_id = v_id and o.move = (x ->> 'move')::smallint;
  update public.fed_meetings set question_id = v_id where meeting = m.meeting;
  return v_id;
end $$;

-- Ghi mức sau từng cuộc họp đã qua và đóng câu hỏi của nó. Mức đọc từ `observations`: số đầu tiên của Fed New York cho một ngày sau ngày họp.
-- Không có số nào trong 10 ngày thì dừng lại chờ người xem, không lấy số xa hơn. Trả số cuộc họp vừa ghi.
create function public.settle_fed_meetings() returns int language plpgsql set search_path = '' as $$
declare
  m public.fed_meetings; v_before numeric; v_period date; v_value numeric; n int := 0;
begin
  for m in select * from public.fed_meetings where upper is null and meeting < (clock_timestamp() at time zone 'UTC')::date order by meeting for update loop
    select upper into v_before from public.fed_meetings where meeting < m.meeting order by meeting desc limit 1;
    select c.period, c.value into v_period, v_value from public.current_observations c join public.indicators i on i.id = c.indicator_id
      where i.source_key = 'nyfed' and i.provider_key = 'effr-target' and c.period between m.meeting + 1 and m.meeting + 10 order by c.period limit 1;
    if v_period is null or v_before is null then return n; end if;
    update public.fed_meetings set upper = v_value where meeting = m.meeting;
    if exists (select 1 from public.questions q where q.id = m.question_id and q.status = 'open') then
      update public.question_outcomes o set happened = (o.move = sign(v_value - v_before)) where o.question_id = m.question_id;
      update public.questions set status = 'resolved', resolved_at = clock_timestamp(), resolved_value = v_value, resolved_period = v_period where id = m.question_id;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function public.open_fed_question(jsonb), public.settle_fed_meetings() from public, anon, authenticated;
grant execute on function public.open_fed_question(jsonb), public.settle_fed_meetings() to service_role;

-- Điểm Brier cộng cả ba khả năng (0 tới 2), cùng thước đo với dự đoán trận bóng. brier_base = người chỉ nói lại tần suất quá khứ.
create view public.fed_scores with (security_invoker = true) as
  select q.id as question_id, h.model_version_id, h.as_of as locked_at,
    round(sum(power(h.probability - o.happened::int, 2)), 6) as brier,
    round(sum(power((h.cause ->> 'baseline')::numeric - o.happened::int, 2)), 6) as brier_base
  from public.questions q
  join public.question_outcomes o on o.question_id = q.id and o.happened is not null
  join public.probability_history h on h.outcome_id = o.id
  where q.kind = 'fed_meeting' and q.status = 'resolved'
  group by q.id, h.model_version_id, h.as_of;
revoke all on public.fed_scores from anon, authenticated, service_role;
grant select on public.fed_scores to anon, authenticated, service_role;

commit;
