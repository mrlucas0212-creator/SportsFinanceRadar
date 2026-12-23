-- Mã ba chữ của đội (ARS, MCI...), nguồn football-data.org gửi kèm đội hình. Dùng làm nhãn ngắn trên biểu đồ.
begin;

alter table public.teams add column code text check (code ~ '^[A-Z0-9]{2,4}$');

-- Trả 'saved', 'unchanged', hoặc 'unknown' khi nguồn này chưa có mã cho đội đó. Mã sai dạng thì bỏ qua như 'unchanged': thiếu nhãn ngắn không đáng làm hỏng lượt nạp.
create function public.ingest_team_code(p_source text, p_team_key text, p_code text) returns text
language plpgsql set search_path = '' as $$
declare v_team bigint; v_old text;
begin
  select t.id, t.code into v_team, v_old from public.provider_ids i join public.teams t on t.id = i.entity_id
    where i.provider = p_source and i.entity_type = 'team' and i.provider_key = p_team_key;
  if v_team is null then return 'unknown'; end if;
  if p_code is null or p_code !~ '^[A-Z0-9]{2,4}$' or v_old is not distinct from p_code then return 'unchanged'; end if;
  update public.teams set code = p_code where id = v_team;
  return 'saved';
end $$;
revoke execute on function public.ingest_team_code(text, text, text) from public, anon, authenticated;
grant execute on function public.ingest_team_code(text, text, text) to service_role;

commit;
