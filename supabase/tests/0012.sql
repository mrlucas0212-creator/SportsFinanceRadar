-- Ngày sinh của người chưa đủ 18 tuổi. Cầu thủ là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.players (slug, full_name, birth_date, birth_date_precision, birth_date_source) values
  ('qt-tre', 'Trẻ', (now() at time zone 'Asia/Ho_Chi_Minh')::date - interval '16 years 3 months', 'day', 'thu'),
  ('qt-vua-du', 'Vừa đủ', (now() at time zone 'Asia/Ho_Chi_Minh')::date - interval '18 years', 'day', 'thu'),
  ('qt-lon', 'Lớn', date '1995-05-05', 'day', 'thu');
insert into public.players (slug, full_name) values ('qt-khong-ro', 'Không rõ');
set local role anon;
do $$
declare r record; n int;
begin
  begin
    perform birth_date from public.players limit 1;
    raise exception 'người ngoài không được đọc cột birth_date' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
  perform slug, full_name, position, birth_date_source from public.players limit 1; -- các cột khác vẫn đọc được
  select b.* into r from public.player_births b join public.players p on p.id = b.player_id where p.slug = 'qt-tre';
  assert r.birth_date is null and r.minor_age = 16, 'chưa đủ 18: chỉ có tuổi';
  select b.* into r from public.player_births b join public.players p on p.id = b.player_id where p.slug = 'qt-vua-du';
  assert r.birth_date is not null and r.minor_age is null, 'đúng sinh nhật 18: đã là người lớn';
  select b.* into r from public.player_births b join public.players p on p.id = b.player_id where p.slug = 'qt-lon';
  assert r.birth_date = date '1995-05-05' and r.minor_age is null, 'người lớn: có ngày sinh';
  select count(*) into n from public.player_births b join public.players p on p.id = b.player_id where p.slug = 'qt-khong-ro';
  assert n = 0, 'không có ngày sinh thì không có dòng';
end $$;
reset role;
set local role service_role;
do $$
begin
  perform birth_date from public.players limit 1; -- worker vẫn đọc được để lập bài đọc ngày
  begin
    truncate public.match_stakes;
    raise exception 'service_role không được truncate' using errcode = 'P0001';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
