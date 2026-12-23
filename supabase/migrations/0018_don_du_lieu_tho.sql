-- Giữ cơ sở dữ liệu dưới trần 500 MB của gói Supabase miễn phí.
-- `raw_payloads` là phần lớn nhanh nhất (năm giải, mỗi ngày một bản lịch đấu và đội hình). Chính sách:
--   * 30 ngày gần nhất: giữ tất cả, để soi lại khi nguồn sai.
--   * Cũ hơn: mỗi nguồn, mỗi đường dẫn, mỗi tháng giữ bản đầu tiên; xoá phần còn lại.
-- `job_runs`: lượt chạy thành công cũ hơn 90 ngày, không còn bản thô nào trỏ tới và không phải lượt thành công mới nhất của việc đó.
-- Bảng vẫn là chỉ-thêm với mọi vai trò: chỉ hàm `maintain_storage` xoá được, qua một cờ trong giao dịch.
begin;

create function public.raw_payloads_guard_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('lucas.pruning', true), '') <> 'on' then
    raise exception 'Bảng % chỉ được thêm, không được sửa hay xoá', tg_table_name using errcode = 'insufficient_privilege';
  end if;
  return null;
end $$;

drop trigger raw_payloads_append_only on public.raw_payloads;
create trigger raw_payloads_append_only before update or truncate on public.raw_payloads
  for each statement execute function public.forbid_change();
create trigger raw_payloads_guard_delete before delete on public.raw_payloads
  for each statement execute function public.raw_payloads_guard_delete();

-- Dọn theo chính sách trên rồi báo dung lượng. Gọi lại bao nhiêu lần cũng được.
create function public.maintain_storage(p_keep_days int default 30, p_keep_job_days int default 90) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n_raw int; n_jobs int;
begin
  if p_keep_days < 7 or p_keep_job_days < p_keep_days then
    raise exception 'Phải giữ ít nhất 7 ngày bản thô, và nhật ký lượt chạy không ngắn hơn bản thô' using errcode = 'check_violation';
  end if;
  perform set_config('lucas.pruning', 'on', true);
  delete from public.raw_payloads r
    where r.fetched_at < now() - make_interval(days => p_keep_days)
      and r.id <> (select min(k.id) from public.raw_payloads k
        where k.provider = r.provider and k.endpoint = r.endpoint
          and date_trunc('month', k.fetched_at at time zone 'UTC') = date_trunc('month', r.fetched_at at time zone 'UTC'));
  get diagnostics n_raw = row_count;
  perform set_config('lucas.pruning', 'off', true);

  delete from public.job_runs j
    where j.status = 'succeeded' and j.started_at < now() - make_interval(days => p_keep_job_days)
      and not exists (select 1 from public.raw_payloads r where r.job_run_id = j.id)
      and j.id <> (select max(k.id) from public.job_runs k where k.job = j.job and k.status = 'succeeded');
  get diagnostics n_jobs = row_count;

  return jsonb_build_object(
    'pruned_raw', n_raw, 'pruned_jobs', n_jobs,
    'database_bytes', pg_database_size(current_database()),
    'tables', (select jsonb_agg(jsonb_build_object('name', t.relname, 'bytes', t.bytes) order by t.bytes desc)
      from (select c.relname, pg_total_relation_size(c.oid) as bytes from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' order by 2 desc limit 5) t));
end $$;
revoke execute on function public.maintain_storage(int, int) from public, anon, authenticated;
grant execute on function public.maintain_storage(int, int) to service_role;

commit;
