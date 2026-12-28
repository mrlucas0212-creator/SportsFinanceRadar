-- Chưa bật khoá: như cũ. Bật rồi: sai khoá hay không gửi khoá thì không thấy dòng nào; đúng khoá thì thấy. Khách không tự bật, tắt hay xem khoá được.
begin;
do $$
declare v bigint; tm bigint; h text := encode(sha256(convert_to('khoa-thu', 'UTF8')), 'hex');
begin
  assert not has_function_privilege('anon', 'public.set_web_key(text)', 'EXECUTE') and not has_function_privilege('authenticated', 'public.set_web_key(text)', 'EXECUTE'), 'khách đổi được khoá';
  assert not has_table_privilege('anon', 'public.web_key', 'SELECT') and not has_table_privilege('service_role', 'public.web_key', 'SELECT'), 'xem được mã băm';
  assert (select count(*) from pg_policies where schemaname = 'public' and qual like '%may_read_engine%') = 7, 'thiếu bảng được canh';
  perform set_config('request.headers', '', true);
  assert public.may_read_engine(), 'chưa bật khoá mà đã chặn';
  perform public.set_web_key(h);
  assert not public.may_read_engine(), 'thiếu tiêu đề mà vẫn đọc được';
  perform set_config('request.headers', '{"accept":"x"}', true);
  assert not public.may_read_engine(), 'không gửi khoá mà vẫn đọc được';
  perform set_config('request.headers', '{"x-radar-key":"sai"}', true);
  assert not public.may_read_engine(), 'sai khoá mà vẫn đọc được';
  perform set_config('request.headers', json_build_object('x-radar-key', h)::text, true);
  assert not public.may_read_engine(), 'gửi mã băm mà vẫn đọc được';
  perform set_config('request.headers', '{"x-radar-key":"khoa-thu"}', true);
  assert public.may_read_engine(), 'đúng khoá mà không đọc được';
  perform public.set_web_key(null);
  perform set_config('request.headers', '', true);
  assert public.may_read_engine(), 'gỡ khoá mà chưa mở lại';
end $$;
set local role anon;
select count(*) from public.ratings; select count(*) from public.shared_ratings; select count(*) from public.match_expectations;
select count(*) from public.probability_history; select count(*) from public.simulation_summaries; select count(*) from public.match_stakes;
rollback;
