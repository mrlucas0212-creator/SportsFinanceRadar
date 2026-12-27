-- Lợi suất cho câu hỏi cuộc họp Fed. Lịch, mức, lợi suất và xác suất trong bài thử là giả.
begin;
do $$ begin
  assert (select count(*) from public.fed_meetings where upper is not null and bill_yield is null) = 0, 'mọi cuộc họp đã có kết quả đều có lợi suất';
  assert (select count(*) from public.fed_meetings where upper is null and bill_yield is not null) = 0, 'cuộc chưa họp thì chưa có';
end $$;
alter table public.fed_meetings disable trigger fed_meetings_keep;
delete from public.fed_meetings;
alter table public.fed_meetings enable trigger fed_meetings_keep;
insert into public.fed_meetings (meeting, upper) values (current_date - 40, 5), (current_date - 3, 5.25), (current_date + 20, null);
update public.fed_meetings set bill_yield = 5.1 where meeting = current_date - 40;
insert into public.model_versions (engine, version, backtest, status) values ('fed_meeting', 'thu-57', '{}', 'candidate');
insert into public.observations (indicator_id, period, value) select id, current_date - 1, 5.25 from public.indicators where provider_key = 'effr-target';
create temp table t57 as select (select id from public.indicators where provider_key = '6 Mo') as ind, (select id from public.model_versions where version = 'thu-57') as ver;
grant all on t57 to service_role;
set local role service_role;
do $$
declare
  t record; body jsonb; v_q bigint;
begin
  select * into t from t57;
  body := jsonb_build_object('slug_vi', 'thu-57', 'slug_en', 'test-57', 'title_vi', 'a', 'title_en', 'b', 'rule_vi', 'a', 'rule_en', 'b', 'meeting', current_date + 20, 'model_version_id', t.ver, 'uses_yield', true,
    'rows', '[{"move":-1,"p":0.1,"baseline":0.2},{"move":0,"p":0.6,"baseline":0.5},{"move":1,"p":0.3,"baseline":0.3}]'::jsonb);
  insert into public.observations (indicator_id, period, value) values (t.ind, current_date - 3, 5);
  assert public.record_fed_yields() = 0, 'mới có số của chính ngày họp thì chờ';
  begin perform public.open_fed_question(body); raise exception 'mở khi chưa có lợi suất' using errcode = 'P0001'; exception when check_violation then null; end;
  insert into public.observations (indicator_id, period, value) values (t.ind, current_date - 2, 5.5), (t.ind, current_date - 1, 6);
  assert public.record_fed_yields() = 1 and public.record_fed_yields() = 0, 'điền một lần';
  assert (select bill_yield = 5.5 from public.fed_meetings where meeting = current_date - 3), 'lấy số một ngày sau cuộc họp, không lấy số muộn hơn';
  begin update public.fed_meetings set bill_yield = 1 where meeting = current_date - 3; raise exception 'sửa được lợi suất' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.fed_meetings set upper = 1 where meeting = current_date - 3; raise exception 'sửa được mức' using errcode = 'P0001'; exception when check_violation then null; end;
  v_q := public.open_fed_question(body);
  assert (select bool_and((h.cause ->> 'bill_yield')::numeric = 5.5 and (h.cause ->> 'upper')::numeric = 5.25) from public.probability_history h join public.question_outcomes o on o.id = h.outcome_id where o.question_id = v_q), 'ghi lại lợi suất đã dùng';
end $$;
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.indicators where source_key = 'ustreasury') = 3, 'ba kỳ hạn hiện ra trang';
  begin perform public.record_fed_yields(); raise exception 'người đọc gọi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
