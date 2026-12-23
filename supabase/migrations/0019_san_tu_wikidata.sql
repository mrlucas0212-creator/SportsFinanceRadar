-- Sân nhà của đội, lấy từ Wikidata (giấy phép CC0). Bảng `venues` và cột `teams.venue_id` có từ 0002 nhưng chưa có gì ghi vào.
-- Worker gửi từng đội kèm sân đã chọn; hàm dưới đây ghi sân, gắn mã Wikidata và nối đội với sân. Gọi lại không sinh trùng.
begin;

update public.data_sources set attribution = 'Wikidata (CC0)', may_display = true, may_redistribute = true, terms_checked_at = '2026-12-23'
  where key = 'wikidata';

-- p: {"team_slug", "team_key" (mã Q của đội), "key" (mã Q của sân), "name", "country_code", "capacity"}.
-- Trả 'saved' khi có gì đổi, 'unchanged' khi không, 'unknown' khi chưa có đội mang slug đó.
create function public.ingest_team_venue(p jsonb) returns text
language plpgsql set search_path = '' as $$
declare
  v_team bigint; v_venue bigint; v_old bigint; v_changed boolean := false;
  v_capacity int := (p ->> 'capacity')::int;
begin
  if coalesce(p ->> 'key', '') !~ '^Q[0-9]+$' or coalesce(p ->> 'team_key', '') !~ '^Q[0-9]+$' or coalesce(btrim(p ->> 'name'), '') = '' then
    raise exception 'Sân từ Wikidata thiếu mã hoặc tên: %', p using errcode = 'check_violation';
  end if;
  select id, venue_id into v_team, v_old from public.teams where slug_en = p ->> 'team_slug';
  if v_team is null then return 'unknown'; end if;

  perform pg_advisory_xact_lock(hashtextextended('venue:' || (p ->> 'key'), 0));
  select entity_id into v_venue from public.provider_ids where provider = 'wikidata' and entity_type = 'venue' and provider_key = p ->> 'key';
  if v_venue is null then
    insert into public.venues (name, country_code, capacity) values (p ->> 'name', p ->> 'country_code', v_capacity) returning id into v_venue;
    insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('venue', v_venue, 'wikidata', p ->> 'key');
    v_changed := true;
  else
    update public.venues set name = p ->> 'name', country_code = p ->> 'country_code', capacity = v_capacity
      where id = v_venue and (name, country_code, capacity) is distinct from (p ->> 'name', p ->> 'country_code', v_capacity);
    v_changed := found;
  end if;

  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('team', v_team, 'wikidata', p ->> 'team_key')
    on conflict (provider, entity_type, provider_key) do nothing;
  if v_old is distinct from v_venue then
    update public.teams set venue_id = v_venue where id = v_team;
    v_changed := true;
  end if;
  return case when v_changed then 'saved' else 'unchanged' end;
end $$;
revoke execute on function public.ingest_team_venue(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_team_venue(jsonb) to service_role;

commit;
