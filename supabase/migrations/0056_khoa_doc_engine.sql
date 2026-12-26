-- Khoá đọc của máy chủ web: lịch sử Radar Index và xác suất không cho tải hàng loạt qua API công khai nữa.
-- Chưa đăng ký khoá thì mọi thứ như cũ, nên chạy tệp này lúc nào cũng an toàn. Việc đặt trang tự đăng ký khoá sau khi trang mới đã chạy đúng,
-- và tự gỡ nếu kiểm lại thấy trang hỏng (scripts/khoa-doc.sh). Cơ sở dữ liệu chỉ giữ mã băm.
create table public.web_key (
  only_one boolean primary key default true check (only_one),
  key_hash text check (key_hash ~ '^[0-9a-f]{64}$'),
  set_at timestamptz not null default now()
);
comment on table public.web_key is 'Mã băm SHA-256 của khoá đọc mà máy chủ web gửi kèm. Rỗng = chưa bật.';
alter table public.web_key enable row level security;
revoke all on public.web_key from public, anon, authenticated, service_role;

-- null = gỡ khoá, mở lại như cũ.
create function public.set_web_key(p_hash text) returns void
language sql security definer set search_path = '' as $$
  insert into public.web_key (key_hash) values (p_hash) on conflict (only_one) do update set key_hash = excluded.key_hash, set_at = now();
$$;
revoke execute on function public.set_web_key(text) from public, anon, authenticated;
grant execute on function public.set_web_key(text) to service_role;

-- Được đọc khi: chưa bật khoá, hoặc gửi đúng khoá, hoặc là người của ban biên tập đã đăng nhập.
create function public.may_read_engine() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.web_key where key_hash is not null)
    or exists (select 1 from public.web_key k where k.key_hash = encode(sha256(convert_to(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-radar-key', ''), 'UTF8')), 'hex'))
    or public.staff_role() is not null
$$;
revoke execute on function public.may_read_engine() from public;
grant execute on function public.may_read_engine() to anon, authenticated, service_role;

-- `(select …)`: Postgres chỉ tính một lần cho cả câu truy vấn, không tính lại ở từng dòng.
-- `predictions` cố ý để mở: dự đoán đã khoá là phần ai cũng được kiểm.
do $$
declare t text;
begin
  foreach t in array array['ratings', 'shared_ratings', 'match_expectations', 'probability_history', 'simulation_summaries', 'match_stakes'] loop
    execute format('alter policy %I on public.%I using ((select public.may_read_engine()) and public.is_public_model(model_version_id))', t || '_read', t);
  end loop;
end $$;
