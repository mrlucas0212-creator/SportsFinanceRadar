-- Giờ bóng lăn chưa chốt. Đội và trận là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
set local role service_role;
do $$
declare
  s bigint; c bigint; se bigint; a bigint; b bigint; m bigint;
  base jsonb := '{"provider_key":"170","competition":{"key":"17","name":"Giải Mẫu"},"season_key":"2027","round":"30",
    "home":{"key":"h17","name":"Đội A"},"away":{"key":"a17","name":"Đội B"},"kickoff_at":"2099-03-20T00:00:00Z",
    "status":"scheduled","minute":null,"score":null,"score_90":null}';
begin
  insert into public.sports (slug, name_vi, name_en) values ('mon-mau-17', 'Môn mẫu', 'Sample') returning id into s;
  insert into public.competitions (sport_id, slug_vi, slug_en, name_vi, name_en, format) values (s, 'giai-mau-17', 'sample-17', 'G', 'G', 'league') returning id into c;
  insert into public.seasons (competition_id, label, start_date, end_date) values (c, '2027', '2027-01-01', '2099-12-31') returning id into se;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-a17', 'team-a17', 'A', 'A') returning id into a;
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (s, 'doi-b17', 'team-b17', 'B', 'B') returning id into b;
  insert into public.provider_ids (entity_type, entity_id, provider, provider_key) values
    ('season', se, 'football-data-org', '17:2027'), ('team', a, 'football-data-org', 'h17'), ('team', b, 'football-data-org', 'a17');

  -- Nguồn cũ không gửi trường này: coi như đã chốt.
  assert public.ingest_match('football-data-org', base) = 'saved', 'lưu được';
  select id into m from public.matches where season_id = se;
  assert (select kickoff_confirmed from public.matches where id = m), 'thiếu trường thì coi như đã chốt';

  perform public.ingest_match('football-data-org', base || '{"kickoff_confirmed":false}');
  assert not (select kickoff_confirmed from public.matches where id = m), 'nguồn báo chưa chốt thì ghi chưa chốt';
  assert not (select kickoff_confirmed from public.match_reports where match_id = m), 'bản ghi của nguồn cũng vậy';
  begin
    insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m, 'mystic', 0.5, 0.3, 0.2);
    raise exception 'không được khoá dự đoán khi chưa chốt giờ' using errcode = 'P0001';
  exception when check_violation then null;
  end;

  perform public.ingest_match('football-data-org', base || '{"kickoff_confirmed":true,"kickoff_at":"2099-03-21T15:00:00Z"}');
  assert (select kickoff_confirmed and kickoff_at = '2099-03-21T15:00:00Z' from public.matches where id = m), 'chốt giờ thì cập nhật cả giờ';
  assert (select count(*) from public.matches where season_id = se) = 1, 'vẫn là một trận';
  insert into public.predictions (match_id, source, p_home, p_draw, p_away) values (m, 'mystic', 0.5, 0.3, 0.2);
end $$;
reset role;
set local role anon;
do $$ begin assert (select count(*) from public.matches where not kickoff_confirmed) = 0, 'người ngoài đọc được cột mới'; end $$;
reset role;
rollback;
