-- Cập nhật tỉ số trận đang đá bằng một khoá hẹp, để không phải đặt khoá service của cơ sở dữ liệu ở nhà cung cấp khác.
-- Người cầm khoá này chỉ đổi được trạng thái và tỉ số của trận đã có sẵn, trong khung giờ đá. Không thêm trận, không đổi giờ, đội hay
-- vòng, không sửa trận đã kết thúc, không đọc được gì thêm. Việc nạp đầy đủ mỗi giờ vẫn đối chiếu và sửa lại theo nguồn.
begin;

create table public.live_key (
  only_one boolean primary key default true check (only_one),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  set_at timestamptz not null default now()
);
comment on table public.live_key is 'Mã băm SHA-256 của khoá cập nhật tỉ số. Khoá do việc đặt Worker tự sinh, thay mới mỗi lần đặt; không ai cần biết khoá gốc.';
alter table public.live_key enable row level security;
revoke all on public.live_key from public, anon, authenticated, service_role;

create function public.set_live_key(p_hash text) returns void
language sql security definer set search_path = '' as $$
  insert into public.live_key (key_hash) values (p_hash)
  on conflict (only_one) do update set key_hash = excluded.key_hash, set_at = now();
$$;
revoke execute on function public.set_live_key(text) from public, anon, authenticated;
grant execute on function public.set_live_key(text) to service_role;

-- p_rows: [{"key": mã trận của nguồn, "status": "live"|"halftime"|"finished", "home": 1, "away": 0}]. Trả số trận có thay đổi.
create function public.live_update(p_key text, p_source text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  x jsonb; m public.matches; s_key text; h_key text; a_key text; n integer := 0; before jsonb;
begin
  if p_key is null or not exists (select 1 from public.live_key k where k.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    raise exception 'Khoá không đúng' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 100 then
    raise exception 'Danh sách trận không hợp lệ' using errcode = '22023';
  end if;
  for x in select value from jsonb_array_elements(p_rows) loop
    if (x ->> 'status') is null or (x ->> 'status') not in ('live', 'halftime', 'finished')
      or coalesce(x ->> 'home', '') !~ '^\d{1,2}$' or coalesce(x ->> 'away', '') !~ '^\d{1,2}$' then continue; end if;
    select mt.* into m from public.matches mt join public.provider_ids i on i.entity_type = 'match' and i.entity_id = mt.id
      where i.provider = p_source and i.provider_key = x ->> 'key'
        and mt.status in ('scheduled', 'live', 'halftime')
        and mt.kickoff_at between now() - interval '6 hours' and now() + interval '15 minutes';
    if not found then continue; end if;
    select provider_key into s_key from public.provider_ids where entity_type = 'season' and provider = p_source and entity_id = m.season_id;
    select provider_key into h_key from public.provider_ids where entity_type = 'team' and provider = p_source and entity_id = m.home_team_id;
    select provider_key into a_key from public.provider_ids where entity_type = 'team' and provider = p_source and entity_id = m.away_team_id;
    if s_key is null or h_key is null or a_key is null then continue; end if;
    before := to_jsonb(m) - 'updated_at';
    -- Mọi thứ ngoài trạng thái và tỉ số lấy từ cơ sở dữ liệu, không lấy từ người gọi. `score_90` để việc nạp mỗi giờ ghi.
    perform public.ingest_match(p_source, jsonb_build_object(
      'provider_key', x ->> 'key', 'competition', jsonb_build_object('key', split_part(s_key, ':', 1)), 'season_key', split_part(s_key, ':', 2),
      'round', m.round, 'home', jsonb_build_object('key', h_key), 'away', jsonb_build_object('key', a_key),
      'kickoff_at', m.kickoff_at, 'kickoff_confirmed', true, 'status', x ->> 'status', 'minute', null,
      'score', jsonb_build_object('home', (x ->> 'home')::int, 'away', (x ->> 'away')::int), 'score_90', null));
    if before is distinct from (select to_jsonb(mt) - 'updated_at' from public.matches mt where mt.id = m.id) then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke execute on function public.live_update(text, text, jsonb) from public, authenticated;
grant execute on function public.live_update(text, text, jsonb) to anon;

commit;
