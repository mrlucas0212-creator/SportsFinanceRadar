-- 0046: sửa bài đang đăng, đính chính, đường dẫn cũ, chống ghi đè, hẹn giờ. Chạy trong một giao dịch rồi hoàn tác.
begin;
insert into public.staff (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'owner', 'Chủ'), ('00000000-0000-0000-0000-0000000000c2', 'editor', 'Biên tập'), ('00000000-0000-0000-0000-0000000000c3', 'writer', 'Viết');
create function pg_temp.fails(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not like p_like then raise exception 'Bị chặn sai lý do: "%", chờ "%"', sqlerrm, p_like; end if;
    return;
  end;
  raise exception 'Lẽ ra phải bị chặn: %', p_like;
end $$;
create function pg_temp.as_user(p_sub text, p_aal text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_sub, 'aal', p_aal)::text, true)
$$;
create temp table t (k text primary key, v bigint) on commit drop;
grant all on t to authenticated, anon;
-- Một trận còn hai giờ nữa đá; sau đó bài thử dời giờ để giả làm trận đã bắt đầu.
with s as (select id from public.seasons order by id limit 1),
  h as (insert into public.teams (slug_vi, slug_en, name_vi, name_en, short_name, sport_id) select 'thu-a', 'thu-a', 'Thử A', 'Thử A', 'A', sport_id from public.competitions limit 1 returning id),
  g as (insert into public.teams (slug_vi, slug_en, name_vi, name_en, short_name, sport_id) select 'thu-b', 'thu-b', 'Thử B', 'Thử B', 'B', sport_id from public.competitions limit 1 returning id),
  m as (insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) select s.id, h.id, g.id, now() + interval '2 hours', 'thu-a-b', 'thu-a-b' from s, h, g returning id)
insert into t select 'match', id from m;

set local role authenticated;
do $$
declare
  body0 jsonb := '{"answer_box": "", "sections": [{"layer": "data", "heading": "A", "paragraphs": ["Một đoạn."]}], "key_numbers": [{"label": "Điểm", "value": "42", "fact_path": "facts.0"}], "faq": []}';
  base jsonb := jsonb_build_object('lang', 'vi', 'kind', 'analysis', 'slug', 'bai-goc', 'title', 'Bài gốc', 'author_id', 1, 'summary', 'Tóm tắt', 'seo_title', 'T', 'seo_description', 'M', 'body', body0,
    'check_report', '{"errors": [], "checked_at": "2026-12-25T00:00:00Z"}'::jsonb);
  a bigint; b bigint; c bigint; rev bigint; first_at timestamptz; m bigint := (select v from t where k = 'match');
begin
  -- Chống ghi đè: hai người mở cùng một bản, người lưu sau bị từ chối.
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c3', 'aal1');
  a := public.article_save(null, base);
  insert into t values ('a', a);
  select max(id) into rev from public.article_revisions where article_id = a;
  perform public.article_save(a, base || jsonb_build_object('base_revision', rev, 'title', 'Bài gốc 2'));
  perform pg_temp.fails(format('select public.article_save(%s, %L)', a, base || jsonb_build_object('base_revision', rev)), 'Bài vừa được lưu ở nơi khác%');
  perform public.article_save(a, base); -- trang quản trị bản cũ không gửi khoá này
  perform pg_temp.fails(format('select public.article_edit_save(%s, %L)', a, base), 'Chỉ tạo bản sửa%');

  -- Hẹn giờ rồi huỷ hẹn: huỷ thì ngày đăng trống lại.
  perform public.article_transition(a, 'submitted');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c2', 'aal2');
  perform public.article_transition(a, 'approved');
  perform public.article_transition(a, 'published', '', now() + interval '1 day');
  assert (select published_at > now() from public.articles where id = a), 'hẹn giờ';
  perform pg_temp.fails(format('select public.article_edit_save(%s, %L)', a, base), 'Chỉ tạo bản sửa%');
  perform public.article_transition(a, 'approved');
  assert (select status = 'approved' and published_at is null and updated_at <= now() from public.articles where id = a), 'huỷ hẹn';
  perform public.article_transition(a, 'published', '', now() - interval '5 days');
  select published_at into first_at from public.articles where id = a;
  assert first_at = now(), 'không nhận giờ đăng lùi';
  perform pg_temp.fails(format('select public.article_transition(%s, ''approved'')', a), 'Không chuyển được%');

  -- Bản sửa: bài trên web không đổi tới khi đăng bản sửa.
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c3', 'aal1');
  perform public.article_edit_save(a, base || '{"title": "Bài đã sửa", "slug": "bai-moi"}');
  assert (select title = 'Bài gốc' and slug = 'bai-goc' from public.articles where id = a), 'bản sửa chưa lên web';
  assert (select count(*) from public.article_revisions where article_id = a and snapshot ->> 'pending' = 'true') = 1, 'bản sửa có trong lịch sử';
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''typo'')', a), 'Không đủ quyền%');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c2', 'aal1');
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''typo'')', a), '%xác thực hai bước%');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c2', 'aal2');
  perform public.article_edit_apply(a, 'typo');
  assert (select title = 'Bài đã sửa' and slug = 'bai-moi' and published_at = first_at from public.articles where id = a), 'bản sửa đã lên web, giữ ngày đăng';
  assert (select article_id = a from public.article_slugs where slug = 'bai-goc'), 'đường dẫn cũ được giữ để chuyển hướng';
  perform pg_temp.fails(format('select public.article_save(null, %L)', base), '%từng thuộc về một bài khác%');
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''typo'')', a), '%không có bản sửa%');

  -- Đổi con số thì không phải lỗi chữ; đính chính phải có lời; biên tập viên không tự duyệt bản sửa của mình.
  perform public.article_edit_save(a, base || jsonb_build_object('slug', 'bai-goc', 'body', jsonb_set(body0, '{key_numbers,0,value}', '"43"')));
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''update'')', a), 'Biên tập viên không tự duyệt%');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c1', 'aal2');
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''typo'')', a), 'Bảng dữ kiện đã đổi%');
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''correction'', ''ngắn'')', a), 'Đính chính cần ghi rõ%');
  perform public.article_edit_apply(a, 'correction', 'Bản đầu ghi 42 điểm, số đúng là 43.');
  assert (select slug = 'bai-goc' from public.articles where id = a), 'đổi về đường dẫn cũ của chính mình được';
  assert (select array_agg(slug) = array['bai-moi'] from public.article_slugs where article_id = a), 'đường dẫn đang dùng không nằm trong bảng chuyển hướng';
  perform public.article_edit_save(a, base || '{"check_report": {"errors": [{"where": "x"}], "checked_at": "2026-12-25T00:00:00Z"}}');
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''update'')', a), 'Bản sửa chưa qua kiểm%');
  perform public.article_edit_discard(a);
  assert (select count(*) from public.article_edits where article_id = a) = 0, 'bỏ bản sửa';
  perform pg_temp.fails('delete from public.article_corrections', '%');

  -- Gỡ rồi đăng lại: giữ ngày đăng gốc, bỏ bản sửa đang chờ.
  perform public.article_edit_save(a, base);
  perform public.article_transition(a, 'withdrawn');
  assert (select count(*) from public.article_edits where article_id = a) = 0, 'gỡ bài thì bỏ bản sửa đang chờ';

  -- Nhận định: hẹn sau giờ bóng lăn thì chặn.
  b := public.article_save(null, base || jsonb_build_object('kind', 'preview', 'slug', 'nhan-dinh', 'match_id', m));
  insert into t values ('b', b);
  perform public.article_transition(b, 'submitted');
  perform public.article_transition(b, 'approved');
  perform pg_temp.fails(format('select public.article_transition(%s, ''published'', '''', now() + interval ''3 hours'')', b), 'Bài nhận định phải lên web trước giờ bóng lăn%');
  perform public.article_transition(b, 'published');
  c := public.article_save(null, base || jsonb_build_object('kind', 'preview', 'slug', 'nhan-dinh-tre', 'match_id', m, 'lang', 'en'));
  insert into t values ('c', c);
  perform public.article_transition(c, 'submitted');
  perform public.article_transition(c, 'approved');
end $$;
reset role;
update public.matches set kickoff_at = now() - interval '1 minute' where id = (select v from t where k = 'match');
-- Kiểm `updated_at`: đặt lùi một ngày (đặt thẳng thì được tôn trọng) rồi xem thao tác nào làm nó nhảy.
update public.articles set updated_at = now() - interval '1 day', published_at = now() - interval '1 day' where id = (select v from t where k = 'a');
set local role authenticated;
do $$
declare
  a bigint := (select v from t where k = 'a'); b bigint := (select v from t where k = 'b'); c bigint := (select v from t where k = 'c');
  p jsonb;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000c1', 'aal2');
  perform public.article_transition(a, 'draft');
  perform public.article_transition(a, 'submitted');
  perform public.article_transition(a, 'approved');
  perform pg_temp.fails(format('select public.article_transition(%s, ''published'', '''', now() + interval ''1 hour'')', a), 'Bài từng đăng thì đăng lại ngay%');
  perform public.article_transition(a, 'published');
  assert (select published_at < now() and updated_at < now() from public.articles where id = a), 'đổi trạng thái không làm nhảy ngày; đăng lại giữ ngày gốc';
  select to_jsonb(x) - 'id' into p from public.articles x where id = a;
  perform public.article_edit_save(a, p || '{"title": "Sửa một chữ"}');
  perform public.article_edit_apply(a, 'typo');
  assert (select title = 'Sửa một chữ' and updated_at < now() from public.articles where id = a), 'lỗi chữ giữ ngày cập nhật';
  perform public.article_edit_save(a, p || '{"title": "Bổ sung"}');
  perform public.article_edit_apply(a, 'update');
  assert (select updated_at = now() from public.articles where id = a), 'bổ sung thì đổi ngày cập nhật';

  -- Trận đã bắt đầu: nhận định chỉ sửa được bằng đính chính công khai, kể cả khi bản sửa đổi loại bài để né.
  perform pg_temp.fails(format('select public.article_transition(%s, ''published'')', c), 'Bài nhận định phải lên web trước giờ bóng lăn%');
  select to_jsonb(x) - 'id' into p from public.articles x where id = b;
  perform public.article_edit_save(b, p || '{"title": "Đổi sau trận", "kind": "analysis"}');
  perform pg_temp.fails(format('select public.article_edit_apply(%s, ''update'')', b), 'Trận đã bắt đầu%');
  perform public.article_edit_apply(b, 'correction', 'Sửa lại tên sân trong đoạn đầu.');
end $$;

set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
begin
  assert (select count(*) from public.article_corrections) = 2, 'người đọc chỉ thấy đính chính, không thấy sửa lỗi chữ';
  assert (select count(*) from public.article_slugs) = 1, 'người đọc tra được đường dẫn cũ';
  perform pg_temp.fails('select made_by from public.article_corrections', 'permission denied%');
  perform pg_temp.fails('select * from public.article_edits', 'permission denied%');
  perform pg_temp.fails('select public.article_edit_apply(1, ''typo'')', 'permission denied%');
end $$;
rollback;
