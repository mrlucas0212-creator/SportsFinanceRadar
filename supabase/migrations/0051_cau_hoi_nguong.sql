-- Câu hỏi ngưỡng tài chính: "EUR/USD ngày 29/1/2027 cao hơn mốc nào?". Bảng đã có từ 0004; ở đây là luật mở, ghi xác suất, đóng và chấm.
-- Cơ sở dữ liệu giữ luật: mốc và ngày chốt không đổi sau khi mở, xác suất chỉ ghi trước giờ chốt, kết quả tự đọc từ số của nguồn.
-- Con số đem chấm là lần ghi đầu tiên (lúc mở). Các lần sau chỉ để người đọc theo dõi.
begin;

alter table public.questions
  add column resolved_value numeric,   -- giá trị của nguồn dùng để đóng câu hỏi
  add column resolved_period date;     -- kỳ của giá trị đó

create or replace function public.keep_resolution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'questions' then
    if old.status = 'resolved' and (new.status, new.resolved_at, new.kind, new.season_id, new.resolved_value, new.resolved_period)
        is distinct from (old.status, old.resolved_at, old.kind, old.season_id, old.resolved_value, old.resolved_period) then
      raise exception 'Câu hỏi % đã đóng, không đổi được', old.id using errcode = 'check_violation';
    end if;
    if old.kind = 'threshold' and (new.kind, new.indicator_id, new.closes_at, new.resolution_rule_vi, new.resolution_rule_en)
        is distinct from (old.kind, old.indicator_id, old.closes_at, old.resolution_rule_vi, old.resolution_rule_en) then
      raise exception 'Câu hỏi % đã mở, không đổi được ngày chốt hay luật', old.id using errcode = 'check_violation';
    end if;
  elsif new.threshold is distinct from old.threshold then
    raise exception 'Mốc của câu hỏi % không đổi được', old.question_id using errcode = 'check_violation';
  elsif old.happened is not null and (new.happened, new.question_id, new.team_id, new.player_id) is distinct from (old.happened, old.question_id, old.team_id, old.player_id) then
    raise exception 'Kết quả của câu hỏi % đã ghi, không đổi được', old.question_id using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- p_rows: [{"threshold": 1.07, "p": 0.49, "baseline": 0.51}], đủ mọi mốc của câu hỏi. p_period: kỳ mới nhất mà con số dựa vào.
-- Trả số dòng ghi; 0 khi kỳ này đã ghi rồi.
create function public.record_threshold_probabilities(p_question_id bigint, p_model_version_id bigint, p_period date, p_rows jsonb)
returns int language plpgsql set search_path = '' as $$
declare
  q public.questions; v_now timestamptz := clock_timestamp(); v_latest date; n int;
begin
  select * into q from public.questions where id = p_question_id and kind = 'threshold' for update;
  if not found or q.status <> 'open' or v_now >= q.closes_at then raise exception 'Câu hỏi % không còn nhận xác suất', p_question_id using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.model_versions v where v.id = p_model_version_id and v.engine = 'threshold') then raise exception 'Phiên bản % không phải của engine ngưỡng', p_model_version_id using errcode = 'check_violation'; end if;
  select max(o.period) into v_latest from public.observations o where o.indicator_id = q.indicator_id;
  if p_period is distinct from v_latest or p_period >= q.closes_at::date then raise exception 'Xác suất phải dựa trên kỳ mới nhất (%) và trước ngày chốt', v_latest using errcode = 'check_violation'; end if;
  if (select array_agg((x ->> 'threshold')::numeric order by (x ->> 'threshold')::numeric) from jsonb_array_elements(p_rows) x)
     is distinct from (select array_agg(o.threshold order by o.threshold) from public.question_outcomes o where o.question_id = q.id) then
    raise exception 'Phải có xác suất cho đúng các mốc của câu hỏi' using errcode = 'check_violation';
  end if;
  if exists (select 1 from (select (x ->> 'p')::numeric as p, lag((x ->> 'p')::numeric) over (order by (x ->> 'threshold')::numeric) as lower from jsonb_array_elements(p_rows) x) s where s.p is null or s.p > s.lower) then
    raise exception 'Mốc cao hơn không thể có xác suất lớn hơn' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.probability_history h join public.question_outcomes o on o.id = h.outcome_id
             where o.question_id = q.id and h.model_version_id = p_model_version_id and h.cause ->> 'period' = p_period::text) then return 0; end if;
  insert into public.probability_history (outcome_id, model_version_id, as_of, probability, cause)
    select o.id, p_model_version_id, v_now, (x ->> 'p')::numeric, jsonb_strip_nulls(jsonb_build_object('period', p_period, 'baseline', (x ->> 'baseline')::numeric))
    from jsonb_array_elements(p_rows) x join public.question_outcomes o on o.question_id = q.id and o.threshold = (x ->> 'threshold')::numeric;
  get diagnostics n = row_count;
  return n;
end $$;

-- Mở câu hỏi và khoá luôn xác suất đầu tiên trong một giao dịch. Đã có câu hỏi cùng slug thì trả null.
create function public.open_threshold_question(p jsonb) returns bigint language plpgsql set search_path = '' as $$
declare v_id bigint;
begin
  insert into public.questions (kind, domain, slug_vi, slug_en, title_vi, title_en, indicator_id, closes_at, resolution_rule_vi, resolution_rule_en)
  values ('threshold', 'finance', p ->> 'slug_vi', p ->> 'slug_en', p ->> 'title_vi', p ->> 'title_en', (p ->> 'indicator_id')::bigint, (p ->> 'closes_at')::timestamptz, p ->> 'rule_vi', p ->> 'rule_en')
  on conflict do nothing returning id into v_id;
  if v_id is null then return null; end if;
  insert into public.question_outcomes (question_id, threshold) select v_id, (x ->> 'threshold')::numeric from jsonb_array_elements(p -> 'rows') x;
  if exists (select 1 from jsonb_array_elements(p -> 'rows') x where x ->> 'baseline' is null) then raise exception 'Lần khoá đầu phải kèm mốc so sánh' using errcode = 'check_violation'; end if;
  perform public.record_threshold_probabilities(v_id, (p ->> 'model_version_id')::bigint, (p ->> 'period')::date, p -> 'rows');
  return v_id;
end $$;

-- Đóng câu hỏi bằng số của nguồn: giá trị ngày chốt; nguồn không công bố ngày đó thì lấy ngày gần nhất trước đó, và chỉ khi đã có số của ngày sau.
-- Trả true khi vừa đóng. Kết quả đọc từ bảng `observations`, không nhận từ worker.
create function public.resolve_threshold_question(p_question_id bigint) returns boolean language plpgsql set search_path = '' as $$
declare
  q public.questions; v_day date; v_period date; v_value numeric;
begin
  select * into q from public.questions where id = p_question_id and kind = 'threshold' for update;
  if not found or q.status <> 'open' or clock_timestamp() < q.closes_at then return false; end if;
  v_day := (q.closes_at at time zone 'UTC')::date;
  if not exists (select 1 from public.observations o where o.indicator_id = q.indicator_id and o.period >= v_day) then return false; end if;
  select c.period, c.value into v_period, v_value from public.current_observations c
    where c.indicator_id = q.indicator_id and c.period between v_day - 6 and v_day order by c.period desc limit 1;
  if v_period is null then return false; end if;
  update public.question_outcomes o set happened = (v_value > o.threshold) where o.question_id = q.id;
  update public.questions set status = 'resolved', resolved_at = clock_timestamp(), resolved_value = v_value, resolved_period = v_period where id = q.id;
  return true;
end $$;

revoke execute on function public.record_threshold_probabilities(bigint, bigint, date, jsonb), public.open_threshold_question(jsonb), public.resolve_threshold_question(bigint) from public, anon, authenticated;
grant execute on function public.record_threshold_probabilities(bigint, bigint, date, jsonb), public.open_threshold_question(jsonb), public.resolve_threshold_question(bigint) to service_role;

-- Điểm của từng câu hỏi đã đóng, chấm lần khoá đầu tiên. Brier = trung bình (xác suất − kết quả)² qua các mốc; càng thấp càng tốt.
-- brier_base = điểm của người chỉ nói tần suất quá khứ, tính sẵn lúc mở.
create view public.threshold_scores with (security_invoker = true) as
  select q.id as question_id, h.model_version_id, min(h.as_of) as locked_at, count(*)::int as outcomes,
    round(avg(power(h.probability - o.happened::int, 2)), 6) as brier,
    round(avg(power((h.cause ->> 'baseline')::numeric - o.happened::int, 2)), 6) as brier_base
  from public.questions q
  join public.question_outcomes o on o.question_id = q.id and o.happened is not null
  join public.probability_history h on h.outcome_id = o.id
  where q.kind = 'threshold' and q.status = 'resolved'
    and h.as_of = (select min(f.as_of) from public.probability_history f where f.outcome_id = o.id and f.model_version_id = h.model_version_id)
  group by q.id, h.model_version_id;
revoke all on public.threshold_scores from anon, authenticated, service_role;
grant select on public.threshold_scores to anon, authenticated, service_role;

commit;
