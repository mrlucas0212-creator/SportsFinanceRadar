-- Huy hiệu đội: đường dẫn ảnh do football-data.org cấp (chủ trang đã xin phép dùng, 24/12/2026). Trang chỉ trỏ tới ảnh của nguồn, không sao về.
begin;

alter table public.teams add column crest_url text check (crest_url ~ '^https://crests\.football-data\.org/[A-Za-z0-9_-]+\.(png|svg)$');

-- Các đội đã nạp: nguồn đặt ảnh theo mã số đội của họ.
update public.teams t set crest_url = 'https://crests.football-data.org/' || i.provider_key || '.png'
  from public.provider_ids i
  where i.entity_type = 'team' and i.entity_id = t.id and i.provider = 'football-data-org' and i.provider_key ~ '^[0-9]+$';

-- Trả 'saved', 'unchanged', hoặc 'unknown' khi nguồn này chưa có mã cho đội đó. Đường dẫn lạ thì bỏ qua như 'unchanged': thiếu huy hiệu không đáng làm hỏng lượt nạp.
create function public.ingest_team_crest(p_source text, p_team_key text, p_url text) returns text
language plpgsql set search_path = '' as $$
declare v_team bigint; v_old text;
begin
  select t.id, t.crest_url into v_team, v_old from public.provider_ids i join public.teams t on t.id = i.entity_id
    where i.provider = p_source and i.entity_type = 'team' and i.provider_key = p_team_key;
  if v_team is null then return 'unknown'; end if;
  if p_url is null or p_url !~ '^https://crests\.football-data\.org/[A-Za-z0-9_-]+\.(png|svg)$' or v_old is not distinct from p_url then return 'unchanged'; end if;
  update public.teams set crest_url = p_url where id = v_team;
  return 'saved';
end $$;
revoke execute on function public.ingest_team_crest(text, text, text) from public, anon, authenticated;
grant execute on function public.ingest_team_crest(text, text, text) to service_role;

commit;
