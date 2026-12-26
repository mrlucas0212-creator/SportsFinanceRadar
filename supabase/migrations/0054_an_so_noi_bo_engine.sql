-- Những con số trang không dùng nhưng khách tải được hàng loạt qua API: đủ để dò lại cách Radar AI tính. Áp cho cả người đăng nhập, vì trang quản trị cũng không đọc.
-- Radar Index, xác suất và số lần thử vẫn đọc được như trên trang. Mã băm của dự đoán đã khoá giữ nguyên, để ai cũng kiểm được.
do $$
declare
  t text; hidden text[]; shown text;
begin
  for t, hidden in values
    ('match_expectations', array['home_rating', 'away_rating']),
    ('simulation_runs', array['seed', 'inputs_hash']),
    ('ratings', array['delta', 'delta_cause'])
  loop
    select string_agg(quote_ident(attname), ', ' order by attnum) into shown from pg_catalog.pg_attribute
      where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped and attname <> all (hidden);
    execute format('revoke select on public.%I from anon, authenticated', t);
    execute format('grant select (%s) on public.%I to anon, authenticated', shown, t);
  end loop;
end $$;
revoke select on public.league_strengths from anon, authenticated;
