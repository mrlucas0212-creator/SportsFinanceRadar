-- Câu hỏi "lạm phát Mỹ kỳ công bố tới": con số so với cùng kỳ, một chữ số, đạt từng mốc không. Mỗi tháng một câu, khoá một lần.
-- Cơ sở dữ liệu giữ luật: chỉ hỏi tháng ngay sau số mới nhất, trước giờ công bố; mức hiện tại và kết quả tự tính từ chỉ số gốc của BLS.
begin;

alter table public.questions add column target_period date; -- kỳ số liệu được hỏi
alter table public.model_versions
  drop constraint model_versions_engine_check,
  add constraint model_versions_engine_check check (engine in ('index', 'match', 'season_sim', 'live', 'threshold', 'fed_meeting', 'inflation'));
alter table public.questions
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold', 'top8', 'top24', 'last16', 'quarter', 'semi', 'final', 'fed_meeting', 'inflation')),
  drop constraint questions_domain_fields,
  add constraint questions_domain_fields check (case domain
    when 'sports' then season_id is not null and indicator_id is null and kind not in ('threshold', 'fed_meeting', 'inflation')
    else season_id is null and kind in ('threshold', 'fed_meeting', 'inflation')
      and num_nulls(indicator_id, closes_at, resolution_rule_vi, resolution_rule_en) = 0 end);
alter table public.questions add constraint questions_target_period check ((kind = 'inflation') = (target_period is not null));

create or replace function public.keep_resolution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'questions' then
    if old.status = 'resolved' and (new.status, new.resolved_at, new.kind, new.season_id, new.resolved_value, new.resolved_period)
        is distinct from (old.status, old.resolved_at, old.kind, old.season_id, old.resolved_value, old.resolved_period) then
      raise exception 'Câu hỏi % đã đóng, không đổi được', old.id using errcode = 'check_violation';
    end if;
    if old.kind in ('threshold', 'fed_meeting', 'inflation') and (new.kind, new.target_period, new.indicator_id, new.closes_at, new.resolution_rule_vi, new.resolution_rule_en)
        is distinct from (old.kind, old.target_period, old.indicator_id, old.closes_at, old.resolution_rule_vi, old.resolution_rule_en) then
      raise exception 'Câu hỏi % đã mở, không đổi được ngày chốt hay luật', old.id using errcode = 'check_violation';
    end if;
  elsif (new.threshold, new.move) is distinct from (old.threshold, old.move) then
    raise exception 'Mốc của câu hỏi % không đổi được', old.question_id using errcode = 'check_violation';
  elsif old.happened is not null and (new.happened, new.question_id, new.team_id, new.player_id) is distinct from (old.happened, old.question_id, old.team_id, old.player_id) then
    raise exception 'Kết quả của câu hỏi % đã ghi, không đổi được', old.question_id using errcode = 'check_violation';
  end if;
  return new;
end $$;

insert into public.indicators (slug_vi, slug_en, name_vi, name_en, description_vi, description_en, unit, decimals, frequency, transform, source_key, provider_key) values
  ('lam-phat-loi-my', 'us-core-inflation', 'Lạm phát lõi của Mỹ', 'US core inflation',
   'Mức tăng giá tiêu dùng so với cùng kỳ năm trước, không tính thực phẩm và năng lượng. Hai nhóm này lên xuống thất thường, nên bỏ ra thì dễ thấy xu hướng giá hơn.',
   'Consumer price growth over a year earlier, leaving out food and energy. Those two swing a lot, so the trend is easier to see without them.',
   '%', 1, 'monthly', 'yoy', 'bls', 'CUUR0000SA0L1E'),
  ('that-nghiep-my', 'us-unemployment-rate', 'Tỉ lệ thất nghiệp của Mỹ', 'US unemployment rate',
   'Phần trăm lực lượng lao động Mỹ đang tìm việc mà chưa có, đã điều chỉnh mùa vụ. Cùng với lạm phát, đây là số Fed theo dõi khi quyết định lãi suất.',
   'The share of the US labor force looking for work without finding it, seasonally adjusted. Along with inflation, it is what the Fed watches when setting rates.',
   '%', 1, 'monthly', 'none', 'bls', 'LNS14000000');

-- Lạm phát so với cùng kỳ của một tháng, một chữ số như con số công bố. Thiếu một trong hai tháng thì trả null.
create function public.inflation_figure(p_indicator_id bigint, p_period date) returns numeric language sql stable set search_path = '' as $$
  select round(100 * (a.value / b.value - 1), 1) from public.current_observations a join public.current_observations b on b.indicator_id = a.indicator_id
  where a.indicator_id = p_indicator_id and a.period = p_period and b.period = (p_period - interval '1 year')::date
$$;

-- p.rows: [{"threshold": 3.7, "p": 0.49, "baseline": 0.51}], xác suất con số từ mốc trở lên. Đã có câu cho tháng đó thì trả null.
create function public.open_inflation_question(p jsonb) returns bigint language plpgsql set search_path = '' as $$
declare
  v_ind bigint; v_period date; v_target date := (p ->> 'target_period')::date; v_closes timestamptz := (p ->> 'closes_at')::timestamptz; v_latest numeric; v_id bigint; v_now timestamptz := clock_timestamp();
begin
  select id into strict v_ind from public.indicators where source_key = 'bls' and provider_key = 'CUUR0000SA0';
  select max(o.period) into v_period from public.observations o where o.indicator_id = v_ind;
  if v_target is distinct from (v_period + interval '1 month')::date then raise exception 'Chỉ hỏi tháng ngay sau số mới nhất (%)', v_period using errcode = 'check_violation'; end if;
  if v_closes is null or v_now >= v_closes or v_closes > v_now + interval '70 days' then raise exception 'Giờ công bố % đã qua hoặc quá xa', v_closes using errcode = 'check_violation'; end if;
  if not exists (select 1 from public.model_versions v where v.id = (p ->> 'model_version_id')::bigint and v.engine = 'inflation') then raise exception 'Phiên bản % không phải của engine lạm phát', p ->> 'model_version_id' using errcode = 'check_violation'; end if;
  v_latest := public.inflation_figure(v_ind, v_period);
  if v_latest is null or not exists (select 1 from public.observations o where o.indicator_id = v_ind and o.period = (v_target - interval '1 year')::date) then raise exception 'Thiếu tháng cần cho phép so với cùng kỳ' using errcode = 'check_violation'; end if;
  if (select count(*) from jsonb_array_elements(p -> 'rows') x where (x ->> 'threshold')::numeric in (v_latest, v_latest + 0.1)) <> 2 then raise exception 'Phải có mốc bằng mức hiện tại (%) và mốc kế trên', v_latest using errcode = 'check_violation'; end if;
  if exists (select 1 from (select (x ->> 'p')::numeric as p, (x ->> 'baseline')::numeric as b, (x ->> 'threshold')::numeric as t,
        lag((x ->> 'p')::numeric) over w as pp, lag((x ->> 'baseline')::numeric) over w as pb from jsonb_array_elements(p -> 'rows') x window w as (order by (x ->> 'threshold')::numeric)) s
      where s.p is null or s.b is null or s.p not between 0 and 1 or s.b not between 0 and 1 or s.p > s.pp or s.b > s.pb or s.t <> round(s.t, 1)) then
    raise exception 'Xác suất phải đủ, kèm mốc so sánh, và không tăng khi mốc cao hơn' using errcode = 'check_violation';
  end if;
  insert into public.questions (kind, domain, slug_vi, slug_en, title_vi, title_en, indicator_id, closes_at, resolution_rule_vi, resolution_rule_en, target_period)
    values ('inflation', 'finance', p ->> 'slug_vi', p ->> 'slug_en', p ->> 'title_vi', p ->> 'title_en', v_ind, v_closes, p ->> 'rule_vi', p ->> 'rule_en', v_target)
    on conflict do nothing returning id into v_id;
  if v_id is null then return null; end if;
  insert into public.question_outcomes (question_id, threshold) select v_id, (x ->> 'threshold')::numeric from jsonb_array_elements(p -> 'rows') x;
  insert into public.probability_history (outcome_id, model_version_id, as_of, probability, cause)
    select o.id, (p ->> 'model_version_id')::bigint, v_now, (x ->> 'p')::numeric, jsonb_build_object('period', v_period, 'baseline', (x ->> 'baseline')::numeric, 'latest', v_latest)
    from jsonb_array_elements(p -> 'rows') x join public.question_outcomes o on o.question_id = v_id and o.threshold = (x ->> 'threshold')::numeric;
  return v_id;
end $$;

-- Đóng câu có số của tháng được hỏi. Nguồn bỏ qua tháng đó (như tháng 10/2025) mà đã có tháng sau thì huỷ: đóng, không kết quả, không chấm.
-- Trả số câu vừa đóng. Kết quả đọc từ bảng `observations`, không nhận từ worker.
create function public.settle_inflation_questions() returns int language plpgsql set search_path = '' as $$
declare q record; v_value numeric; n int := 0;
begin
  for q in select id, indicator_id, target_period from public.questions where kind = 'inflation' and status = 'open' order by target_period for update loop
    v_value := public.inflation_figure(q.indicator_id, q.target_period);
    if v_value is null and not exists (select 1 from public.observations o where o.indicator_id = q.indicator_id and o.period > q.target_period) then continue; end if;
    if v_value is not null then update public.question_outcomes o set happened = (v_value >= o.threshold) where o.question_id = q.id; end if;
    update public.questions set status = 'resolved', resolved_at = clock_timestamp(), resolved_value = v_value, resolved_period = q.target_period where id = q.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.inflation_figure(bigint, date), public.open_inflation_question(jsonb), public.settle_inflation_questions() from public, anon, authenticated;
grant execute on function public.inflation_figure(bigint, date), public.open_inflation_question(jsonb), public.settle_inflation_questions() to service_role;

-- Brier trung bình qua các mốc (0 tới 1), cùng thước đo với câu hỏi EUR/USD. brier_base = người chỉ nói lại các lần đổi đã thấy.
create view public.inflation_scores with (security_invoker = true) as
  select q.id as question_id, h.model_version_id, h.as_of as locked_at,
    round(avg(power(h.probability - o.happened::int, 2)), 6) as brier,
    round(avg(power((h.cause ->> 'baseline')::numeric - o.happened::int, 2)), 6) as brier_base
  from public.questions q
  join public.question_outcomes o on o.question_id = q.id and o.happened is not null
  join public.probability_history h on h.outcome_id = o.id
  where q.kind = 'inflation' and q.status = 'resolved'
  group by q.id, h.model_version_id, h.as_of;
revoke all on public.inflation_scores from anon, authenticated, service_role;
grant select on public.inflation_scores to anon, authenticated, service_role;

commit;
