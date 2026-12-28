-- 0065: bài sau trận do máy soạn. Trận, đội và bài là giả. Chạy trong một giao dịch rồi hoàn tác.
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
  h bigint; g bigint; done bigint; old bigint; ahead bigint; vi bigint; en bigint;
  p jsonb := '{"kind": "recap", "lang": "vi", "slug": "may-sau-a-b", "title": "Thử A thắng thử B", "summary": "Tóm tắt thử.", "seo_title": "Tiêu đề SEO thử", "seo_description": "Mô tả SEO thử.",
    "body": {"answer_box": "Câu trả lời.", "sections": [{"layer": "data", "heading": "A", "paragraphs": ["Một đoạn."]}], "key_numbers": [{"label": "Điểm", "value": "42", "fact_path": "facts.0"}], "faq": []},
    "sources": [{"name": "Nguồn", "url": "https://example.com"}], "check_report": {"errors": [], "warnings": [], "checked_at": "2026-12-26T00:00:00Z"}}';
begin
  insert into public.teams (slug_vi, slug_en, name_vi, name_en, short_name, sport_id) values ('sau-a', 'sau-a', 'Sau A', 'Sau A', 'A', sport) returning id into h;
  insert into public.teams (slug_vi, slug_en, name_vi, name_en, short_name, sport_id) values ('sau-b', 'sau-b', 'Sau B', 'Sau B', 'B', sport) returning id into g;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en, status, home_score, away_score) values (season, h, g, now() - interval '1 day', 'sau-1', 'sau-1', 'finished', 2, 1) returning id into done;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en, status, home_score, away_score) values (season, g, h, now() - interval '5 days', 'sau-2', 'sau-2', 'finished', 0, 0) returning id into old;
  insert into public.matches (season_id, home_team_id, away_team_id, kickoff_at, slug_vi, slug_en) values (season, g, h, now() + interval '2 days', 'sau-3', 'sau-3') returning id into ahead;

  assert not has_function_privilege('anon', 'public.article_machine_recap_submit(jsonb)', 'execute'), 'khách không gọi được';
  assert not has_function_privilege('authenticated', 'public.article_machine_recap_submit(jsonb)', 'execute'), 'người đăng nhập không gọi được';
  assert has_function_privilege('service_role', 'public.article_machine_recap_submit(jsonb)', 'execute'), 'khoá máy chủ gọi được';

  vi := public.article_machine_recap_submit(p || jsonb_build_object('match_id', done));
  assert (select status = 'published' and kind = 'recap' and created_by = public.machine_writer() and body ->> 'origin' = 'machine' and competition_id is not null from public.articles where id = vi), 'bài lên web ngay, có dấu máy soạn';
  en := public.article_machine_recap_submit(p || jsonb_build_object('match_id', done, 'lang', 'en', 'slug', 'machine-recap-a-b'));
  assert (select a.translation_group = b.translation_group from public.articles a, public.articles b where a.id = vi and b.id = en), 'hai ngôn ngữ của cùng trận thành một cặp';
  update public.articles set status = 'withdrawn' where id = vi;
  assert public.article_machine_recap_submit(p || jsonb_build_object('match_id', done, 'slug', 'may-sau-a-b-2')) is null, 'bài đã gỡ không tự lên lại';

  perform pg_temp.fails(format('select public.article_machine_recap_submit(%L)', p || jsonb_build_object('match_id', ahead)), '%chưa có kết quả%');
  perform pg_temp.fails(format('select public.article_machine_recap_submit(%L)', p || jsonb_build_object('match_id', old)), '%quá 4 ngày%');
  perform pg_temp.fails(format('select public.article_machine_recap_submit(%L)', p || jsonb_build_object('match_id', done, 'kind', 'preview')), '%chỉ nhận bài sau trận%');
  perform pg_temp.fails(format('select public.article_machine_recap_submit(%L)', p || jsonb_build_object('match_id', done, 'check_report', '{"errors": [{"where": "x", "message": "y"}], "warnings": [], "checked_at": "2026-12-26T00:00:00Z"}'::jsonb)), '%chưa qua kiểm%');
  perform pg_temp.fails(format('select public.article_machine_recap_submit(%L)', jsonb_set(p, '{body,sections,0,layer}', '"mystic"') || jsonb_build_object('match_id', done)), '%huyền học%');
end $$;
rollback;
