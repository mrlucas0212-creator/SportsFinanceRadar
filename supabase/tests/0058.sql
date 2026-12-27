-- Câu hỏi lạm phát kỳ tới. Chỉ số giá, lịch và xác suất trong bài thử là giả.
begin;
insert into public.model_versions (engine, version, backtest, status) values ('inflation', 'thu-58', '{}', 'candidate');
create temp table t58 as select (select id from public.indicators where provider_key = 'CUUR0000SA0') as ind, (select id from public.model_versions where version = 'thu-58') as ver;
grant all on t58 to service_role;
-- 1/2030 tới 2/2031; tháng 3/2030 thiếu để thử câu bị huỷ.
insert into public.observations (indicator_id, period, value)
  select t.ind, d::date, 100 + extract(month from age(d, '2030-01-01')) * 0.2 + extract(year from age(d, '2030-01-01')) * 3
  from t58 t, generate_series('2030-01-01'::timestamp, '2031-01-01', '1 month') d;
set local role service_role;
do $$
declare
  t record; body jsonb; v_q bigint; v_new bigint; bad text;
begin
  select * into t from t58;
  assert public.inflation_figure(t.ind, '2031-01-01') = 3.0, 'lạm phát một chữ số';
  body := jsonb_build_object('slug_vi', 'thu-58', 'slug_en', 'test-58', 'title_vi', 'a', 'title_en', 'b', 'rule_vi', 'a', 'rule_en', 'b', 'target_period', '2031-02-01', 'closes_at', clock_timestamp() + interval '10 days', 'model_version_id', t.ver,
    'rows', '[{"threshold":2.9,"p":0.8,"baseline":0.7},{"threshold":3.0,"p":0.6,"baseline":0.5},{"threshold":3.1,"p":0.2,"baseline":0.3}]'::jsonb);
  foreach bad in array array['{"target_period":"2031-03-01"}', '{"closes_at":"2020-01-01T00:00:00Z"}', '{"closes_at":"2099-01-01T00:00:00Z"}', '{"model_version_id":0}',
    '{"rows":[{"threshold":3.0,"p":0.6,"baseline":0.5}]}', '{"rows":[{"threshold":3.0,"p":0.2,"baseline":0.5},{"threshold":3.1,"p":0.6,"baseline":0.3}]}', '{"rows":[{"threshold":3.0,"p":0.6},{"threshold":3.1,"p":0.2,"baseline":0.3}]}'] loop
    begin perform public.open_inflation_question(body || bad::jsonb); raise exception 'nhận câu sai: %', bad using errcode = 'P0001'; exception when check_violation then null; end;
  end loop;
  v_q := public.open_inflation_question(body);
  assert v_q is not null and public.open_inflation_question(body) is null, 'mỗi tháng một câu';
  assert (select count(*) = 3 and bool_and((h.cause ->> 'latest')::numeric = 3.0) from public.probability_history h join public.question_outcomes o on o.id = h.outcome_id where o.question_id = v_q), 'khoá đủ mốc kèm mức hiện tại';
  begin update public.questions set target_period = '2031-05-01' where id = v_q; raise exception 'đổi được tháng' using errcode = 'P0001'; exception when check_violation then null; end;
  assert public.settle_inflation_questions() = 0, 'chưa có số thì chờ';
  -- 100,2 → 103,2 là 2,99%: làm tròn thành 3,0 nên mốc 3,0 đạt, 3,1 không.
  insert into public.observations (indicator_id, period, value) values (t.ind, '2031-02-01', 103.2);
  assert public.settle_inflation_questions() = 1 and public.settle_inflation_questions() = 0, 'chốt một lần';
  assert (select resolved_value = 3.0 and resolved_period = '2031-02-01' from public.questions where id = v_q), 'ghi con số công bố';
  assert (select array_agg(happened order by threshold) from public.question_outcomes where question_id = v_q) = array[true, true, false], 'bằng mốc là đạt';
  assert (select brier = round((0.04 + 0.16 + 0.04) / 3, 6) and brier_base = round((0.09 + 0.25 + 0.09) / 3, 6) from public.inflation_scores where question_id = v_q), 'điểm';
  -- Nguồn bỏ qua tháng 3/2031: đã có tháng 4 thì huỷ, không chấm.
  v_new := public.open_inflation_question(body || '{"slug_vi":"thu-58b","slug_en":"test-58b","target_period":"2031-03-01"}');
  insert into public.observations (indicator_id, period, value) values (t.ind, '2031-04-01', 104);
  assert public.settle_inflation_questions() = 1, 'huỷ câu thiếu số';
  assert (select status = 'resolved' and resolved_value is null from public.questions where id = v_new) and not exists (select 1 from public.inflation_scores where question_id = v_new), 'câu huỷ không có điểm';
end $$;
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.inflation_scores) >= 0, 'người đọc xem được điểm';
  begin perform public.settle_inflation_questions(); raise exception 'người đọc gọi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
