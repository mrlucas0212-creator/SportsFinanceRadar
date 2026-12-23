-- Dọn dữ liệu thô. Mọi dòng là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  j_old bigint; j_ref bigint; j_last bigint; r jsonb;
begin
  insert into public.job_runs (job, status, started_at, finished_at) values ('thu-18', 'succeeded', now() - interval '200 days', now() - interval '200 days') returning id into j_old;
  insert into public.job_runs (job, status, started_at, finished_at) values ('thu-18', 'succeeded', now() - interval '150 days', now() - interval '150 days') returning id into j_ref;
  insert into public.job_runs (job, status, started_at, finished_at) values ('thu-18', 'succeeded', now() - interval '120 days', now() - interval '120 days') returning id into j_last;
  insert into public.job_runs (job, status, started_at, finished_at, error) values ('thu-18', 'failed', now() - interval '199 days', now() - interval '199 days', 'x');
  -- Tháng cũ: ba bản cùng đường dẫn và một bản đường dẫn khác. Gần đây: hai bản.
  insert into public.raw_payloads (provider, endpoint, params_hash, body, job_run_id, fetched_at) values
    ('football-data-org', 'thu/a', 'h', '{}', j_ref, date_trunc('month', now() - interval '150 days') + interval '1 day'),
    ('football-data-org', 'thu/a', 'h', '{}', null, date_trunc('month', now() - interval '150 days') + interval '2 days'),
    ('football-data-org', 'thu/a', 'h', '{}', null, date_trunc('month', now() - interval '150 days') + interval '3 days'),
    ('football-data-org', 'thu/b', 'h', '{}', null, date_trunc('month', now() - interval '150 days') + interval '2 days'),
    ('football-data-org', 'thu/a', 'h', '{}', null, now() - interval '3 days'),
    ('football-data-org', 'thu/a', 'h', '{}', null, now() - interval '2 days');

  begin
    delete from public.raw_payloads where endpoint like 'thu/%';
    raise exception 'xoá tay phải bị từ chối' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.maintain_storage(3);
    raise exception 'giữ quá ít ngày phải bị từ chối' using errcode = 'P0001';
  exception when check_violation then null;
  end;

  r := public.maintain_storage();
  assert (r ->> 'pruned_raw')::int = 2, 'tháng cũ: xoá hai bản sau, giữ bản đầu: ' || r::text;
  assert (select count(*) from public.raw_payloads where endpoint = 'thu/a') = 3, 'còn bản đầu tháng cũ và hai bản gần đây';
  assert (select count(*) from public.raw_payloads where endpoint = 'thu/b') = 1, 'đường dẫn khác giữ bản của nó';
  assert exists (select 1 from public.raw_payloads where job_run_id = j_ref), 'bản được giữ là bản đầu tiên';
  assert (r ->> 'pruned_jobs')::int = 1, 'chỉ xoá lượt thành công cũ không ai trỏ tới: ' || r::text;
  assert not exists (select 1 from public.job_runs where id = j_old), 'lượt cũ đã xoá';
  assert (select count(*) from public.job_runs where job = 'thu-18') = 3, 'giữ lượt có bản thô, lượt mới nhất và lượt lỗi';
  assert (r ->> 'database_bytes')::bigint > 0 and jsonb_array_length(r -> 'tables') = 5, 'có báo dung lượng';
  assert (public.maintain_storage() ->> 'pruned_raw')::int = 0, 'gọi lại không xoá thêm';
  begin
    delete from public.raw_payloads where endpoint like 'thu/%';
    raise exception 'sau khi dọn vẫn không xoá tay được' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role anon;
do $$
begin
  perform public.maintain_storage();
  raise exception 'anon không được dọn';
exception when insufficient_privilege then null;
end $$;
reset role;
rollback;
