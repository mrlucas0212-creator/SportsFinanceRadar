-- Bài nhận định tài chính do máy soạn, cùng luật với bài trận đấu (0051): chỉ khoá máy chủ gọi được, phải qua bộ kiểm, có dấu `origin = machine`.
-- Khác ở chỗ không gắn trận: `topic` ghép hai ngôn ngữ thành một cặp. Mỗi chủ đề mỗi ngôn ngữ chỉ đăng một lần; bài đã rút thì không tự lên lại.
begin;
create function public.article_machine_finance_submit(p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.machine_writer();
  a public.articles;
  grp uuid;
  writer bigint := (select id from public.authors where slug = 'ban-bien-tap');
begin
  if writer is null then raise exception 'Thiếu tác giả ban-bien-tap' using errcode = 'P0002'; end if;
  if p ->> 'kind' is distinct from 'finance' then raise exception 'Hàm này chỉ nhận bài tài chính' using errcode = '22023'; end if;
  if p ->> 'lang' is null or p ->> 'lang' not in ('vi', 'en') then raise exception 'Ngôn ngữ không hợp lệ' using errcode = '22023'; end if;
  if p ->> 'topic' is null or p ->> 'topic' !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Chủ đề không hợp lệ' using errcode = '22023'; end if;
  if not public.article_ready(p -> 'check_report') then raise exception 'Bài chưa qua kiểm: còn lỗi phải sửa' using errcode = '22023'; end if;
  if not public.article_complete(p ->> 'summary', p ->> 'seo_title', p ->> 'seo_description', p -> 'body') then
    raise exception 'Bài còn thiếu tóm tắt, tiêu đề SEO, mô tả SEO hoặc thân bài' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p -> 'body' -> 'sections') s where s ->> 'layer' = 'mystic') then
    raise exception 'Máy không viết lớp huyền học' using errcode = '22023';
  end if;
  grp := md5('bai-tai-chinh:' || (p ->> 'topic'))::uuid;
  perform pg_advisory_xact_lock(hashtextextended('article_machine_finance_submit', 0));
  if exists (select 1 from public.articles x where x.translation_group = grp and x.lang = p ->> 'lang') then return null; end if;
  insert into public.articles (translation_group, lang, kind, slug, title, summary, body, sources, seo_title, seo_description, noindex, author_id, status, published_at, check_report, created_by)
  values (grp, p ->> 'lang', 'finance', p ->> 'slug', p ->> 'title', p ->> 'summary', (p -> 'body') || '{"origin": "machine"}', coalesce(p -> 'sources', '[]'),
    p ->> 'seo_title', p ->> 'seo_description', false, writer, 'published', now(), p -> 'check_report', me)
  returning * into a;
  insert into public.article_revisions (article_id, saved_by, snapshot) values (a.id, me, to_jsonb(a));
  insert into public.audit_log (actor, action, entity, entity_id, detail) values (me, 'article_machine_finance_submit', 'article', a.id::text, jsonb_build_object('topic', p ->> 'topic', 'lang', a.lang, 'published', true));
  return a.id;
end $$;
revoke all on function public.article_machine_finance_submit(jsonb) from public, anon, authenticated;
grant execute on function public.article_machine_finance_submit(jsonb) to service_role;
commit;
