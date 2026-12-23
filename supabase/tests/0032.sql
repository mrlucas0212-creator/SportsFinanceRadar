-- Lucas Index chung. Đội và con số là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
do $$
declare
  sport bigint := (select id from public.sports where slug = 'football');
  a bigint; mv bigint; hidden bigint;
begin
  insert into public.teams (sport_id, slug_vi, slug_en, name_vi, name_en) values (sport, 'ic-a', 'ic-a', 'A', 'A') returning id into a;
  insert into public.model_versions (engine, version, status, backtest) values ('match', 'ic-chinh', 'primary', '{}') returning id into mv;
  insert into public.model_versions (engine, version, status) values ('match', 'ic-thu', 'candidate') returning id into hidden;
  insert into public.shared_ratings (model_version_id, as_of, team_id, rating, rating_sd, rank) values (mv, '2026-12-23', a, 1700.5, 45, 1), (hidden, '2026-12-23', a, 1600, 45, 1);
  begin
    insert into public.shared_ratings (model_version_id, as_of, team_id, rating, rating_sd, rank) values (mv, '2026-12-23', a, 1701, 45, 1);
    raise exception 'mỗi đội mỗi ngày một dòng' using errcode = 'P0001';
  exception when unique_violation then null;
  end;
  begin
    insert into public.shared_ratings (model_version_id, as_of, team_id, rating, rating_sd, rank) values (mv, '2026-12-24', a, 1701, 0, 1);
    raise exception 'độ bất định phải dương' using errcode = 'P0001';
  exception when check_violation then null;
  end;
  begin
    update public.shared_ratings set rating = 1;
    raise exception 'bảng phải là chỉ-thêm' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
set local role anon;
do $$
begin
  assert (select count(*) from public.shared_ratings r join public.teams t on t.id = r.team_id where t.slug_en = 'ic-a') = 1, 'người ngoài chỉ thấy bản chính';
  begin
    insert into public.shared_ratings (model_version_id, as_of, team_id, rating, rating_sd, rank) select model_version_id, '2027-01-01', team_id, 1, 1, 1 from public.shared_ratings limit 1;
    raise exception 'anon không được ghi' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
