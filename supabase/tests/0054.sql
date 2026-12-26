-- Câu hỏi cuộc họp Fed. Lịch, mức và xác suất trong bài thử là giả.
begin;
alter table public.fed_meetings disable trigger fed_meetings_keep;
delete from public.fed_meetings;
alter table public.fed_meetings enable trigger fed_meetings_keep;
insert into public.fed_meetings (meeting, upper) values (current_date - 40, 5), (current_date - 20, 5.25), (current_date + 20, null), (current_date + 60, null);
insert into public.model_versions (engine, version, backtest, status) values ('fed_meeting', 'thu-54', '{}', 'primary'), ('threshold', 'thu-54', '{}', 'candidate');
insert into public.observations (indicator_id, period, value) select id, current_date - 1, 5.5 from public.indicators where provider_key = 'effr-target';
create temp table t54 as select (select id from public.indicators where provider_key = 'effr-target') as ind, (select id from public.model_versions where version = 'thu-54' and engine = 'fed_meeting') as ver,
  (select id from public.model_versions where version = 'thu-54' and engine = 'threshold') as wrong, null::bigint as q;
grant all on t54 to service_role, anon;
set local role service_role;
do $$
declare
  t record; v_q bigint; body jsonb; bad jsonb;
begin
  select * into t from t54;
  body := jsonb_build_object('slug_vi', 'thu-54', 'slug_en', 'test-54', 'title_vi', 'a', 'title_en', 'b', 'rule_vi', 'a', 'rule_en', 'b', 'meeting', current_date + 20, 'model_version_id', t.ver,
    'rows', '[{"move":-1,"p":0.1,"baseline":0.2},{"move":0,"p":0.6,"baseline":0.5},{"move":1,"p":0.3,"baseline":0.3}]'::jsonb);
  begin perform public.open_fed_question(body); raise exception 'mở khi Fed vừa đổi ngoài lịch' using errcode = 'P0001'; exception when check_violation then null; end;
  insert into public.observations (indicator_id, period, value) values (t.ind, current_date - 1, 5.25);
  foreach bad in array array[
    jsonb_build_object('meeting', current_date + 60), jsonb_build_object('model_version_id', t.wrong),
    '{"rows":[{"move":-1,"p":0.4,"baseline":0.5},{"move":0,"p":0.6,"baseline":0.5}]}',
    '{"rows":[{"move":-1,"p":0.1,"baseline":0.2},{"move":0,"p":0.6,"baseline":0.5},{"move":1,"p":0.4,"baseline":0.3}]}',
    '{"rows":[{"move":-1,"p":0.1},{"move":0,"p":0.6,"baseline":0.5},{"move":1,"p":0.3,"baseline":0.5}]}'] loop
    begin perform public.open_fed_question(body || bad); raise exception 'lọt %', bad using errcode = 'P0001'; exception when check_violation then null; end;
  end loop;
  v_q := public.open_fed_question(body);
  assert v_q is not null and public.open_fed_question(body) is null, 'mở một lần';
  assert public.settle_fed_meetings() = 0, 'chưa họp thì chưa chốt';
  begin update public.questions set closes_at = now() + interval '40 days' where id = v_q; raise exception 'đổi được ngày chốt' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.question_outcomes set move = -1 where question_id = v_q and move = 1; raise exception 'đổi được đáp án' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.fed_meetings set meeting = current_date + 21 where question_id = v_q; raise exception 'dời được cuộc họp đã có câu hỏi' using errcode = 'P0001'; exception when check_violation then null; end;
  begin update public.fed_meetings set upper = 1 where meeting = current_date - 20; raise exception 'sửa được mức cũ' using errcode = 'P0001'; exception when check_violation then null; end;
  begin delete from public.fed_meetings where question_id = v_q; raise exception 'xoá được cuộc họp' using errcode = 'P0001'; exception when insufficient_privilege or check_violation then null; end;
  update t54 set q = v_q;
end $$;
reset role;
-- Giả như cuộc họp đã qua hai ngày (chỉ làm được khi tắt trigger).
alter table public.fed_meetings disable trigger fed_meetings_keep;
update public.fed_meetings set meeting = current_date - 2 where question_id = (select q from t54);
alter table public.fed_meetings enable trigger fed_meetings_keep;
set local role service_role;
do $$
declare v_q bigint := (select q from t54); v_ind bigint := (select ind from t54);
begin
  -- Đã có số của hôm qua (5,25): giữ nguyên. Số cùng ngày họp không được dùng.
  insert into public.observations (indicator_id, period, value) values (v_ind, current_date - 2, 5);
  assert public.settle_fed_meetings() = 1 and public.settle_fed_meetings() = 0, 'chốt một lần, không chốt cuộc chưa tới';
  assert (select array_agg(happened order by move) = array[false, true, false] from public.question_outcomes where question_id = v_q), 'giữ nguyên';
  assert (select upper = 5.25 from public.fed_meetings where question_id = v_q) and (select status = 'resolved' and resolved_value = 5.25 and resolved_period = current_date - 1 from public.questions where id = v_q), 'ghi mức và kỳ dùng để chốt';
  begin update public.questions set resolved_value = 2 where id = v_q; raise exception 'sửa được kết quả' using errcode = 'P0001'; exception when check_violation then null; end;
end $$;
reset role;
set local role anon;
do $$
declare s record;
begin
  select * into s from public.fed_scores where question_id = (select q from t54);
  -- 0,1² + 0,4² + 0,3² = 0,26; mốc 0,2² + 0,5² + 0,3² = 0,38.
  assert s.brier = 0.26 and s.brier_base = 0.38, 'chấm cả ba khả năng';
  assert not exists (select 1 from public.indicators where provider_key = 'effr-target') and exists (select 1 from public.indicators where provider_key = 'effr'), 'chuỗi chốt không hiện ra trang, chuỗi cũ còn nguyên';
  begin perform 1 from public.fed_meetings; raise exception 'người đọc thấy bảng lịch' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
  begin perform public.settle_fed_meetings(); raise exception 'người đọc gọi được' using errcode = 'P0001'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
-- Tăng và giảm, chạy trên hàm thật với hai cuộc họp liền nhau.
begin;
alter table public.fed_meetings disable trigger fed_meetings_keep;
delete from public.fed_meetings;
alter table public.fed_meetings enable trigger fed_meetings_keep;
insert into public.fed_meetings (meeting, upper) values (current_date - 60, 5), (current_date - 40, null), (current_date - 20, null), (current_date - 15, null);
insert into public.observations (indicator_id, period, value) select i.id, current_date - d, v from public.indicators i, (values (39, 5.5), (19, 5.25), (3, 9)) as x (d, v) where i.provider_key = 'effr-target';
do $$ begin
  assert public.settle_fed_meetings() = 2, 'thiếu số trong 10 ngày thì dừng, không lấy số xa';
  assert (select array_agg(upper order by meeting) = array[5, 5.5, 5.25, null]::numeric[] from public.fed_meetings), 'mức sau từng cuộc';
end $$;
rollback;
