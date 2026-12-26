-- Câu hỏi ngưỡng tài chính. Giá trị và xác suất là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.model_versions (engine, version, backtest, status) values ('threshold', 'thu-50', '{}', 'primary');
insert into public.observations (indicator_id, period, value) select id, current_date - 1, 1.0695 from public.indicators where slug_en = 'eur-usd';
create temp table t50 as select (select id from public.indicators where slug_en = 'eur-usd') as ind, (select id from public.model_versions where version = 'thu-50') as ver, null::bigint as q;
grant all on t50 to service_role, anon;
set local role service_role;
do $$
declare
  t record; q bigint; body jsonb; good jsonb := '[{"threshold":1.06,"p":0.8,"baseline":0.7},{"threshold":1.07,"p":0.4,"baseline":0.5}]';
begin
  select * into t from t50;
  body := jsonb_build_object('slug_vi', 'thu-50', 'slug_en', 'test-50', 'title_vi', 'a', 'title_en', 'b', 'rule_vi', 'a', 'rule_en', 'b', 'indicator_id', t.ind,
    'closes_at', now() + interval '20 days', 'model_version_id', t.ver, 'period', current_date - 1, 'rows', good);
  begin perform public.open_threshold_question(body || '{"rows":[{"threshold":1.06,"p":0.3,"baseline":0.7},{"threshold":1.07,"p":0.4,"baseline":0.5}]}'); raise exception 'lọt xác suất tăng theo mốc' using errcode = 'P0001'; exception when check_violation then null; end;
  begin perform public.open_threshold_question(body || '{"rows":[{"threshold":1.06,"p":0.8}]}'); raise exception 'lọt lần đầu thiếu mốc so' using errcode = 'P0001'; exception when check_violation then null; end;
  begin perform public.open_threshold_question(body || jsonb_build_object('period', current_date - 2)); raise exception 'lọt kỳ cũ' using errcode = 'P0001'; exception when check_violation then null; end;
  assert not exists (select 1 from public.questions where slug_en = 'test-50'), 'mở hỏng thì không để lại câu hỏi';
  q := public.open_threshold_question(body);
  assert q is not null and public.open_threshold_question(body) is null, 'mở một lần';
  assert public.record_threshold_probabilities(q, t.ver, current_date - 1, good) = 0, 'cùng kỳ thì không ghi thêm';
  begin perform public.record_threshold_probabilities(q, t.ver, current_date - 1, '[{"threshold":1.06,"p":0.8}]'); raise exception 'lọt thiếu mốc' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.questions set closes_at = now() + interval '40 days' where id = q; raise exception 'đổi được ngày chốt' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.question_outcomes set threshold = 1.05 where question_id = q and threshold = 1.06; raise exception 'đổi được mốc' using errcode = 'P0001'; exception when check_violation then null; end;
  insert into public.observations (indicator_id, period, value) values (t.ind, current_date, 1.075);
  assert public.record_threshold_probabilities(q, t.ver, current_date, '[{"threshold":1.06,"p":0.95},{"threshold":1.07,"p":0.7}]') = 2, 'kỳ mới thì ghi thêm';
  assert not public.resolve_threshold_question(q), 'chưa tới giờ chốt thì chưa đóng';
  update t50 set q = q.id from (select q as id) q;
end $$;
reset role;
-- Giả như đã tới ngày chốt: lùi giờ chốt về hôm nay (chỉ làm được khi tắt trigger).
alter table public.questions disable trigger questions_keep_resolution;
update public.questions set closes_at = date_trunc('day', now(), 'UTC') where slug_en = 'test-50';
alter table public.questions enable trigger questions_keep_resolution;
set local role service_role;
do $$
declare q bigint := (select t50.q from t50); v bigint := (select ver from t50);
begin
  begin perform public.record_threshold_probabilities(q, v, current_date, '[{"threshold":1.06,"p":0.99},{"threshold":1.07,"p":0.99}]'); raise exception 'ghi được sau giờ chốt' using errcode = 'P0001'; exception when check_violation then null; end;
  assert public.resolve_threshold_question(q), 'đóng'; assert not public.resolve_threshold_question(q), 'đóng một lần';
  assert (select array_agg(happened order by threshold) = array[true, true] from public.question_outcomes where question_id = q), 'cả hai mốc đều vượt';
  begin update public.questions set resolved_value = 2 where id = q; raise exception 'sửa được kết quả' using errcode = 'P0001'; exception when check_violation then null; end;
end $$;
reset role;
set local role anon;
do $$
declare s record;
begin
  select * into s from public.threshold_scores where question_id = (select t50.q from t50);
  -- Chấm lần khoá đầu: (0,2² + 0,6²)/2 = 0,2; mốc: (0,3² + 0,5²)/2 = 0,17.
  assert s.brier = 0.2 and s.brier_base = 0.17 and s.outcomes = 2, 'chấm lần khoá đầu, không chấm lần sau';
  begin perform public.resolve_threshold_question(1); raise exception 'người đọc gọi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
