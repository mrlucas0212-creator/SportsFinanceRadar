begin;
create or replace function public.open_fed_question(p jsonb) returns bigint language plpgsql set search_path = '' as $$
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
create or replace function public.keep_fed_meeting() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.upper is not null or (old.question_id is not null and (tg_op = 'DELETE' or (new.meeting, new.question_id) is distinct from (old.meeting, old.question_id))) then
    raise exception 'Cuộc họp % đã có câu hỏi hoặc kết quả, không đổi được', old.meeting using errcode = 'check_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop function public.record_fed_yields();
alter table public.fed_meetings drop column bill_yield;
-- Bỏ số liệu của bốn chỉ số thêm ở 0057; nạp lại được từ nguồn bất cứ lúc nào.
alter table public.observations disable trigger user;
delete from public.observations o using public.indicators i where i.id = o.indicator_id and (i.source_key = 'ustreasury' or i.provider_key = 'FM/D.U2.EUR.4F.KR.DFR.LEV');
alter table public.observations enable trigger user;
delete from public.indicators where source_key = 'ustreasury' or provider_key = 'FM/D.U2.EUR.4F.KR.DFR.LEV';
alter table public.raw_payloads disable trigger user;
delete from public.raw_payloads where provider = 'ustreasury';
alter table public.raw_payloads enable trigger user;
delete from public.data_sources where key = 'ustreasury';
commit;
