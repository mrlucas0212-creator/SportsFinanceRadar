-- Lợi suất trái phiếu Kho bạc Mỹ và lãi suất ECB thành trang chỉ số; câu hỏi cuộc họp Fed được tính tới lợi suất 6 tháng.
-- Câu đã khoá không đổi: chỉ câu mở sau này, bằng phiên bản engine có khai `yield`, mới dùng lợi suất.
begin;

insert into public.data_sources (key, name, terms_url, attribution, may_display, may_redistribute, terms_checked_at) values
  ('ustreasury', 'U.S. Department of the Treasury', 'https://home.treasury.gov/subfooter/site-policies-and-notices',
   'Source: U.S. Department of the Treasury, Daily Treasury Par Yield Curve Rates.', true, true, '2026-12-26');
insert into public.indicators (slug_vi, slug_en, name_vi, name_en, description_vi, description_en, unit, decimals, frequency, transform, source_key, provider_key) values
  ('loi-suat-my-6-thang', 'us-6-month-yield', 'Lợi suất trái phiếu Mỹ 6 tháng', 'US 6-month Treasury yield',
   'Lãi suất nhà đầu tư đòi khi cho chính phủ Mỹ vay sáu tháng. Kỳ hạn ngắn nên con số bám sát điều thị trường chờ ở vài cuộc họp Fed sắp tới.',
   'What investors ask for lending to the US government for six months. Being so short, it tracks what markets expect from the next few Fed meetings.',
   '%', 2, 'daily', 'none', 'ustreasury', '6 Mo'),
  ('loi-suat-my-2-nam', 'us-2-year-yield', 'Lợi suất trái phiếu Mỹ 2 năm', 'US 2-year Treasury yield',
   'Lãi suất nhà đầu tư đòi khi cho chính phủ Mỹ vay hai năm. Con số phản ánh kỳ vọng về đường đi của lãi suất Fed trong hai năm tới.',
   'What investors ask for lending to the US government for two years. It reflects where markets see Fed rates heading over that time.',
   '%', 2, 'daily', 'none', 'ustreasury', '2 Yr'),
  ('loi-suat-my-10-nam', 'us-10-year-yield', 'Lợi suất trái phiếu Mỹ 10 năm', 'US 10-year Treasury yield',
   'Lãi suất nhà đầu tư đòi khi cho chính phủ Mỹ vay mười năm. Lãi vay mua nhà ở Mỹ và giá nhiều loại tài sản trên thế giới lấy số này làm mốc.',
   'What investors ask for lending to the US government for ten years. US mortgage rates and many asset prices around the world are set against it.',
   '%', 2, 'daily', 'none', 'ustreasury', '10 Yr'),
  ('lai-suat-ecb', 'ecb-deposit-rate', 'Lãi suất tiền gửi của ECB', 'ECB deposit facility rate',
   'Lãi suất Ngân hàng Trung ương châu Âu trả cho tiền các ngân hàng gửi qua đêm. Đây là lãi suất chính sách chính của khu vực đồng euro.',
   'What the European Central Bank pays banks on overnight deposits. It is the main policy rate for the euro area.',
   '%', 2, 'daily', 'none', 'ecb', 'FM/D.U2.EUR.4F.KR.DFR.LEV');

-- Lợi suất 6 tháng của ngày giao dịch cuối cùng tính tới một ngày sau cuộc họp: số thị trường đưa ra khi đã biết quyết định đó.
alter table public.fed_meetings add column bill_yield numeric;
alter table public.fed_meetings disable trigger fed_meetings_keep;
update public.fed_meetings m set bill_yield = v.y from (values
  ('1994-02-04', 3.49), ('1994-03-22', 3.90), ('1994-05-17', 4.73), ('1994-07-06', 4.90), ('1994-08-16', 5.11), ('1994-09-27', 5.37),
  ('1994-11-15', 6.04), ('1994-12-20', 6.43), ('1995-02-01', 6.47), ('1995-03-28', 6.04), ('1995-05-23', 5.89), ('1995-07-06', 5.50),
  ('1995-08-22', 5.69), ('1995-09-26', 5.60), ('1995-11-15', 5.50), ('1995-12-19', 5.29), ('1996-01-31', 4.98), ('1996-03-26', 5.19),
  ('1996-05-21', 5.32), ('1996-07-03', 5.43), ('1996-08-20', 5.30), ('1996-09-24', 5.28), ('1996-11-13', 5.27), ('1996-12-17', 5.28),
  ('1997-02-05', 5.28), ('1997-03-25', 5.59), ('1997-05-20', 5.50), ('1997-07-02', 5.26), ('1997-08-19', 5.36), ('1997-09-30', 5.27),
  ('1997-11-12', 5.37), ('1997-12-16', 5.42), ('1998-02-04', 5.22), ('1998-03-31', 5.24), ('1998-05-19', 5.36), ('1998-07-01', 5.17),
  ('1998-08-18', 5.19), ('1998-09-29', 4.49), ('1998-11-17', 4.51), ('1998-12-22', 4.68), ('1999-02-03', 4.55), ('1999-03-30', 4.53),
  ('1999-05-18', 4.78), ('1999-06-30', 5.01), ('1999-08-24', 5.04), ('1999-10-05', 5.09), ('1999-11-16', 5.44), ('1999-12-21', 5.81),
  ('2000-02-02', 5.86), ('2000-03-21', 6.11), ('2000-05-16', 6.44), ('2000-06-28', 6.22), ('2000-08-22', 6.37), ('2000-10-03', 6.32),
  ('2000-11-15', 6.34), ('2000-12-19', 5.82), ('2001-01-31', 4.81), ('2001-03-20', 4.29), ('2001-05-15', 3.67), ('2001-06-27', 3.64),
  ('2001-08-21', 3.37), ('2001-10-02', 2.24), ('2001-11-06', 1.75), ('2001-12-11', 1.74), ('2002-01-30', 1.89), ('2002-03-19', 2.12),
  ('2002-05-07', 1.91), ('2002-06-26', 1.76), ('2002-08-13', 1.61), ('2002-09-24', 1.63), ('2002-11-06', 1.27), ('2002-12-10', 1.26),
  ('2003-01-29', 1.19), ('2003-03-18', 1.18), ('2003-05-06', 1.14), ('2003-06-25', 0.96), ('2003-08-12', 1.05), ('2003-09-16', 1.02),
  ('2003-10-28', 1.04), ('2003-12-09', 1.03), ('2004-01-28', 1.02), ('2004-03-16', 1.01), ('2004-05-04', 1.17), ('2004-06-30', 1.64),
  ('2004-08-10', 1.73), ('2004-09-21', 1.93), ('2004-11-10', 2.29), ('2004-12-14', 2.47), ('2005-02-02', 2.76), ('2005-03-22', 3.14),
  ('2005-05-03', 3.17), ('2005-06-30', 3.38), ('2005-08-09', 3.78), ('2005-09-20', 3.83), ('2005-11-01', 4.25), ('2005-12-13', 4.30),
  ('2006-01-31', 4.60), ('2006-03-28', 4.83), ('2006-05-10', 4.99), ('2006-06-29', 5.24), ('2006-08-08', 5.15), ('2006-09-20', 5.04),
  ('2006-10-25', 5.18), ('2006-12-12', 5.07), ('2007-01-31', 5.16), ('2007-03-21', 5.08), ('2007-05-09', 4.95), ('2007-06-28', 4.93),
  ('2007-08-07', 5.01), ('2007-09-18', 4.09), ('2007-10-31', 3.95), ('2007-12-11', 3.20), ('2008-01-30', 2.07), ('2008-03-18', 1.22),
  ('2008-04-30', 1.73), ('2008-06-25', 2.16), ('2008-08-05', 1.92), ('2008-09-16', 1.03), ('2008-10-29', 1.00), ('2008-12-16', 0.19),
  ('2009-01-28', 0.35), ('2009-03-18', 0.40), ('2009-04-29', 0.29), ('2009-06-24', 0.31), ('2009-08-12', 0.28), ('2009-09-23', 0.19),
  ('2009-11-04', 0.16), ('2009-12-16', 0.15), ('2010-01-27', 0.15), ('2010-03-16', 0.23), ('2010-04-28', 0.23), ('2010-06-23', 0.19),
  ('2010-08-10', 0.19), ('2010-09-21', 0.19), ('2010-11-03', 0.17), ('2010-12-14', 0.20), ('2011-01-26', 0.17), ('2011-03-15', 0.14),
  ('2011-04-27', 0.10), ('2011-06-22', 0.07), ('2011-08-09', 0.06), ('2011-09-21', 0.03), ('2011-11-02', 0.04), ('2011-12-13', 0.05),
  ('2012-01-25', 0.08), ('2012-03-13', 0.15), ('2012-04-25', 0.15), ('2012-06-20', 0.15), ('2012-08-01', 0.14), ('2012-09-13', 0.13),
  ('2012-10-24', 0.16), ('2012-12-12', 0.11), ('2013-01-30', 0.12), ('2013-03-20', 0.11), ('2013-05-01', 0.08), ('2013-06-19', 0.09),
  ('2013-07-31', 0.08), ('2013-09-18', 0.03), ('2013-10-30', 0.08), ('2013-12-18', 0.09), ('2014-01-29', 0.06), ('2014-03-19', 0.09),
  ('2014-04-30', 0.05), ('2014-06-18', 0.05), ('2014-07-30', 0.05), ('2014-09-17', 0.04), ('2014-10-29', 0.06), ('2014-12-17', 0.12),
  ('2015-01-28', 0.07), ('2015-03-18', 0.12), ('2015-04-29', 0.06), ('2015-06-17', 0.08), ('2015-07-29', 0.15), ('2015-09-17', 0.10),
  ('2015-10-28', 0.21), ('2015-12-16', 0.48), ('2016-01-27', 0.45), ('2016-03-16', 0.47), ('2016-04-27', 0.39), ('2016-06-15', 0.36),
  ('2016-07-27', 0.39), ('2016-09-21', 0.39), ('2016-11-02', 0.52), ('2016-12-14', 0.65), ('2017-02-01', 0.64), ('2017-03-15', 0.89),
  ('2017-05-03', 1.00), ('2017-06-14', 1.13), ('2017-07-26', 1.13), ('2017-09-20', 1.19), ('2017-11-01', 1.29), ('2017-12-13', 1.48),
  ('2018-01-31', 1.64), ('2018-03-21', 1.95), ('2018-05-02', 2.02), ('2018-06-13', 2.07), ('2018-08-01', 2.22), ('2018-09-26', 2.37),
  ('2018-11-08', 2.52), ('2018-12-19', 2.55), ('2019-01-30', 2.46), ('2019-03-20', 2.50), ('2019-05-01', 2.46), ('2019-06-19', 2.04),
  ('2019-07-31', 2.04), ('2019-09-18', 1.92), ('2019-10-30', 1.57), ('2019-12-11', 1.57), ('2020-01-29', 1.57), ('2020-03-18', 0.06),
  ('2020-04-29', 0.11), ('2020-06-10', 0.18), ('2020-07-29', 0.11), ('2020-09-16', 0.11), ('2020-11-05', 0.11), ('2020-12-16', 0.09),
  ('2021-01-27', 0.08), ('2021-03-17', 0.03), ('2021-04-28', 0.04), ('2021-06-16', 0.06), ('2021-07-28', 0.05), ('2021-09-22', 0.04),
  ('2021-11-03', 0.07), ('2021-12-15', 0.13), ('2022-01-26', 0.43), ('2022-03-16', 0.81), ('2022-05-04', 1.37), ('2022-06-15', 2.24),
  ('2022-07-27', 2.90), ('2022-09-21', 3.87), ('2022-11-02', 4.57), ('2022-12-14', 4.70), ('2023-02-01', 4.76), ('2023-03-22', 4.80),
  ('2023-05-03', 5.04), ('2023-06-14', 5.33), ('2023-07-26', 5.56), ('2023-09-20', 5.52), ('2023-11-01', 5.50), ('2023-12-13', 5.31),
  ('2024-01-31', 5.15), ('2024-03-20', 5.36), ('2024-05-01', 5.42), ('2024-06-12', 5.36), ('2024-07-31', 5.08), ('2024-09-18', 4.46),
  ('2024-11-07', 4.42), ('2024-12-18', 4.29), ('2025-01-29', 4.27), ('2025-03-19', 4.27), ('2025-05-07', 4.28), ('2025-06-18', 4.33),
  ('2025-07-30', 4.31), ('2025-09-17', 3.81), ('2025-10-29', 3.79), ('2025-12-10', 3.62), ('2026-01-28', 3.62), ('2026-03-18', 3.76),
  ('2026-04-29', 3.71), ('2026-06-17', 3.92), ('2026-07-29', 3.98), ('2026-09-16', 4.20), ('2026-10-28', 4.28), ('2026-12-09', 4.54)) as v (meeting, y) where m.meeting = v.meeting::date;
alter table public.fed_meetings enable trigger fed_meetings_keep;

create or replace function public.keep_fed_meeting() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.bill_yield is not null and new.bill_yield is distinct from old.bill_yield then
      raise exception 'Lợi suất sau cuộc họp % đã ghi, không đổi được', old.meeting using errcode = 'check_violation';
    end if;
    -- Lợi suất tới sau mức lãi suất nên được điền một lần vào cuộc họp đã có kết quả.
    if (new.meeting, new.upper, new.question_id) is not distinct from (old.meeting, old.upper, old.question_id) then return new; end if;
  end if;
  if old.upper is not null or (old.question_id is not null and (tg_op = 'DELETE' or (new.meeting, new.question_id) is distinct from (old.meeting, old.question_id))) then
    raise exception 'Cuộc họp % đã có câu hỏi hoặc kết quả, không đổi được', old.meeting using errcode = 'check_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Điền lợi suất cho cuộc họp đã có kết quả. Chỉ điền khi nguồn đã có số từ ngày sau cuộc họp trở đi, để không lấy nhầm số trước quyết định.
create function public.record_fed_yields() returns int language plpgsql set search_path = '' as $$
declare v_id bigint; n int;
begin
  select id into v_id from public.indicators where source_key = 'ustreasury' and provider_key = '6 Mo';
  update public.fed_meetings m set bill_yield = (select c.value from public.current_observations c where c.indicator_id = v_id and c.period between m.meeting - 4 and m.meeting + 1 order by c.period desc limit 1)
    where m.upper is not null and m.bill_yield is null
      and exists (select 1 from public.observations o where o.indicator_id = v_id and o.period > m.meeting)
      and exists (select 1 from public.observations o where o.indicator_id = v_id and o.period between m.meeting - 4 and m.meeting + 1);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.record_fed_yields() from public, anon, authenticated;
grant execute on function public.record_fed_yields() to service_role;

-- Như 0055, thêm `uses_yield`: câu tính tới lợi suất thì ghi lại đúng con số đã dùng.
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
  if coalesce((p ->> 'uses_yield')::boolean, false) and v_before.bill_yield is null then raise exception 'Chưa có lợi suất sau cuộc họp %', v_before.meeting using errcode = 'check_violation'; end if;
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
    select o.id, (p ->> 'model_version_id')::bigint, v_now, (x ->> 'p')::numeric, jsonb_strip_nulls(jsonb_build_object('baseline', (x ->> 'baseline')::numeric, 'upper', v_before.upper, 'bill_yield', case when (p ->> 'uses_yield')::boolean then v_before.bill_yield end))
    from jsonb_array_elements(p -> 'rows') x join public.question_outcomes o on o.question_id = v_id and o.move = (x ->> 'move')::smallint;
  update public.fed_meetings set question_id = v_id where meeting = m.meeting;
  return v_id;
end $$;

commit;
