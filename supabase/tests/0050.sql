-- 0050 và 0051: bài do máy soạn, qua cổng thì lên web ngay. Trận, đội và bài là giả. Chạy trong một giao dịch rồi hoàn tác.
begin;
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
do $$
declare
  season bigint := (select id from public.seasons order by id limit 1);
  sport bigint := (select sport_id from public.competitions limit 1);
  h bigint; g bigint; far bigint; near bigint; vi bigint; en bigint;
  p jsonb := '{"kind": "preview", "lang": "vi", "slug": "may-thu-a-b", "title": "Nhận định thử A gặp thử B", "summary": "Tóm tắt thử.", "seo_title": "Tiêu đề SEO thử", "seo_description": "Mô tả SEO thử.",
    "body": {"answer_box": "Câu trả lời.", "sections": [{"layer": "data", "heading": "A", "paragraphs": ["Một đoạn."]}], "key_numbers": [{"label": "Điểm", "value": "42", "fact_path": "facts.0"}], "faq": []},
    "sources": [{"name": "Nguồn", "url": "https://example.com"}], "check_report": {"errors": [], "warnings": [], "checked_at": "2026-12-26T00:00:00Z"}}';
begin
  insert into public.teams (slug_vi, slug_en, name_vi, name_en, short_name, sport_id) values ('may-a', 'may-a', 'Máy A', 'Máy A', 'A', sport) returning id into h;
  insert into public.teams (slug_vi, slug_en, name_vi, name_en, short_name, sport_id) values ('may-b', 'may-b', 'Máy B', 'Máy B', 'B', sport) returning id into g;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, h, g, now() + interval '2 days', 'may-1', 'may-1') returning id into far;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, g, h, now() + interval '1 hour', 'may-2', 'may-2') returning id into near;

  assert not has_function_privilege('anon', 'public.article_machine_submit(jsonb)', 'execute'), 'khách không gọi được';
  assert not has_function_privilege('authenticated', 'public.article_machine_submit(jsonb)', 'execute'), 'người đăng nhập không gọi được';
  assert has_function_privilege('service_role', 'public.article_machine_submit(jsonb)', 'execute'), 'khoá máy chủ gọi được';

  vi := public.article_machine_submit(p || jsonb_build_object('match_id', far));
  assert (select status = 'published' and published_at <= now() and created_by = public.machine_writer() and body ->> 'origin' = 'machine' and competition_id is not null from public.articles where id = vi), 'bài lên web ngay, có dấu máy soạn';
  assert (select count(*) = 1 from public.article_revisions where article_id = vi), 'có bản lưu đầu tiên';
  assert (select count(*) = 1 from public.audit_log where action = 'article_machine_submit' and entity_id = vi::text), 'có dòng nhật ký';
  assert public.article_machine_submit(p || jsonb_build_object('match_id', far, 'slug', 'may-thu-a-b-2')) is null, 'trận đã có bài cùng ngôn ngữ thì không tạo thêm';
  en := public.article_machine_submit(p || jsonb_build_object('match_id', far, 'lang', 'en', 'slug', 'machine-test-a-b'));
  assert (select a.translation_group = b.translation_group from public.articles a, public.articles b where a.id = vi and b.id = en), 'hai ngôn ngữ của cùng trận thành một cặp';

  perform pg_temp.fails(format('select public.article_machine_submit(%L)', p || jsonb_build_object('match_id', near)), '%đã sát giờ%');
  perform pg_temp.fails(format('select public.article_machine_submit(%L)', p || jsonb_build_object('match_id', far, 'kind', 'analysis')), '%chỉ gửi bài nhận định%');
  perform pg_temp.fails(format('select public.article_machine_submit(%L)', p || jsonb_build_object('match_id', far, 'lang', 'en', 'check_report', '{"errors": [{"where": "x", "message": "y"}], "warnings": [], "checked_at": "2026-12-26T00:00:00Z"}'::jsonb)), '%chưa qua kiểm%');
  perform pg_temp.fails(format('select public.article_machine_submit(%L)', jsonb_set(p, '{body,sections,0,layer}', '"mystic"') || jsonb_build_object('match_id', far, 'lang', 'en')), '%huyền học%');
  perform pg_temp.fails(format('select public.article_machine_submit(%L)', (p - 'summary') || jsonb_build_object('match_id', far, 'lang', 'en')), '%còn thiếu%');
end $$;
rollback;
