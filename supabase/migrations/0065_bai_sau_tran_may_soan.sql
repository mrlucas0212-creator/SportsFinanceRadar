-- Bài sau trận do máy soạn, cùng luật với bài nhận định (0051): chỉ khoá máy chủ gọi được, phải qua bộ kiểm, có dấu `origin = machine`, lên web ngay.
-- Khác ở chỗ trận phải đã có kết quả và mới đá trong bốn ngày; bài đã gỡ thì không tự lên lại (như bài tài chính, 0059).
begin;
create function public.article_machine_recap_submit(p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.machine_writer();
  m public.matches;
  a public.articles;
  grp uuid;
  writer bigint := (select id from public.authors where slug = 'ban-bien-tap');
begin
  if writer is null then raise exception 'Thiếu tác giả ban-bien-tap' using errcode = 'P0002'; end if;
  if p ->> 'kind' is distinct from 'recap' then raise exception 'Hàm này chỉ nhận bài sau trận' using errcode = '22023'; end if;
  if p ->> 'lang' is null or p ->> 'lang' not in ('vi', 'en') then raise exception 'Ngôn ngữ không hợp lệ' using errcode = '22023'; end if;
  select * into m from public.matches where id = (p ->> 'match_id')::bigint;
  if m.id is null then raise exception 'Không có trận %', p ->> 'match_id' using errcode = 'P0002'; end if;
  if m.status <> 'finished' or m.home_score is null or m.away_score is null then raise exception 'Trận % chưa có kết quả', m.id using errcode = '22023'; end if;
  if m.kickoff_at < now() - interval '4 days' then raise exception 'Trận % đã đá quá 4 ngày: không nhận bài sau trận nữa', m.id using errcode = '22023'; end if;
  if not public.article_ready(p -> 'check_report') then raise exception 'Bài chưa qua kiểm: còn lỗi phải sửa' using errcode = '22023'; end if;
  if not public.article_complete(p ->> 'summary', p ->> 'seo_title', p ->> 'seo_description', p -> 'body') then
    raise exception 'Bài còn thiếu tóm tắt, tiêu đề SEO, mô tả SEO hoặc thân bài' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p -> 'body' -> 'sections') s where s ->> 'layer' = 'mystic') then
    raise exception 'Máy không viết lớp huyền học' using errcode = '22023';
  end if;
  -- Hai lượt nạp chạy cùng lúc không được tạo hai bài cho một trận.
  perform pg_advisory_xact_lock(hashtextextended('article_machine_recap_submit', m.id));
  if exists (select 1 from public.articles x where x.match_id = m.id and x.kind = 'recap' and x.lang = p ->> 'lang') then return null; end if;
  -- Bản ngôn ngữ kia do máy soạn cho cùng trận thì ghép thành một cặp; không tự ghép với bài của người.
  select x.translation_group into grp from public.articles x
    where x.match_id = m.id and x.kind = 'recap' and x.created_by = me and x.lang <> p ->> 'lang' and x.status <> 'withdrawn' order by x.id desc limit 1;
  insert into public.articles (translation_group, lang, kind, slug, title, summary, body, sources, seo_title, seo_description, noindex, author_id, competition_id, match_id, status, published_at, check_report, created_by)
  values (coalesce(grp, gen_random_uuid()), p ->> 'lang', 'recap', p ->> 'slug', p ->> 'title', p ->> 'summary', (p -> 'body') || '{"origin": "machine"}', coalesce(p -> 'sources', '[]'),
    p ->> 'seo_title', p ->> 'seo_description', false, writer, (select s.competition_id from public.seasons s where s.id = m.season_id), m.id, 'published', now(), p -> 'check_report', me)
  returning * into a;
  insert into public.article_revisions (article_id, saved_by, snapshot) values (a.id, me, to_jsonb(a));
  insert into public.audit_log (actor, action, entity, entity_id, detail) values (me, 'article_machine_recap_submit', 'article', a.id::text, jsonb_build_object('match_id', m.id, 'lang', a.lang, 'published', true));
  return a.id;
end $$;

revoke all on function public.article_machine_recap_submit(jsonb) from public, anon, authenticated;
grant execute on function public.article_machine_recap_submit(jsonb) to service_role;
commit;
