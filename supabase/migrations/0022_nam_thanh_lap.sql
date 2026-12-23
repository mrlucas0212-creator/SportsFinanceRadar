-- Năm thành lập của đội bóng, lấy từ Wikidata (CC0). Cột `teams.founded_on` đã có từ 0002; đây chỉ thêm hàm ghi cho worker.
-- Chỉ ghi năm (ngày 1/1, độ chính xác 'year'). Không đè lên năm do người nhập tay (nguồn khác 'wikidata').
-- p: {"team_slug", "team_key" (mã Q của đội), "year"}. Trả 'saved', 'unchanged', hoặc 'unknown' khi chưa có đội mang slug đó.
begin;

create function public.ingest_team_founded(p jsonb) returns text
language plpgsql set search_path = '' as $$
declare
  v_team bigint; v_source text; v_old date;
  v_year int := (p ->> 'year')::int;
begin
  if coalesce(p ->> 'team_key', '') !~ '^Q[0-9]+$' or v_year is null or v_year < 1850 or v_year > extract(year from now())::int then
    raise exception 'Năm thành lập từ Wikidata không hợp lệ: %', p using errcode = 'check_violation';
  end if;
  select id, founded_on, founded_on_source into v_team, v_old, v_source from public.teams where slug_en = p ->> 'team_slug';
  if v_team is null then return 'unknown'; end if;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values ('team', v_team, 'wikidata', p ->> 'team_key')
    on conflict (provider, entity_type, provider_key) do nothing;
  if v_source is not null and v_source <> 'wikidata' then return 'unchanged'; end if;
  if v_old is not distinct from make_date(v_year, 1, 1) then return 'unchanged'; end if;
  update public.teams set founded_on = make_date(v_year, 1, 1), founded_on_precision = 'year', founded_on_source = 'wikidata' where id = v_team;
  return 'saved';
end $$;
revoke execute on function public.ingest_team_founded(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_team_founded(jsonb) to service_role;

commit;
