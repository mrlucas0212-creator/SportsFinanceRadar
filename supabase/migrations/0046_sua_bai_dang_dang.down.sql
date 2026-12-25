-- Hoàn tác 0046: về quy trình 0036–0037. Mất bản sửa đang chờ, nhật ký đính chính và bảng đường dẫn cũ.
begin;
drop function public.article_edit_apply(bigint, text, text);
drop function public.article_edit_discard(bigint);
drop function public.article_edit_save(bigint, jsonb);
create or replace function public.article_save(p_id bigint, p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_staff(array['owner', 'editor', 'writer'], false);
  r text := public.staff_role();
  a public.articles;
begin
  if p_id is null then
    insert into public.articles (translation_group, lang, kind, slug, title, summary, body, sources, seo_title, seo_description, noindex, author_id, category_id, competition_id, team_id, match_id, check_report, created_by)
    values (coalesce((p ->> 'translation_group')::uuid, gen_random_uuid()), p ->> 'lang', p ->> 'kind', p ->> 'slug', p ->> 'title', coalesce(p ->> 'summary', ''),
      coalesce(p -> 'body', '{"answer_box": "", "sections": [], "key_numbers": [], "faq": []}'), coalesce(p -> 'sources', '[]'), coalesce(p ->> 'seo_title', ''), coalesce(p ->> 'seo_description', ''),
      coalesce((p ->> 'noindex')::boolean, false), (p ->> 'author_id')::bigint, (p ->> 'category_id')::bigint, (p ->> 'competition_id')::bigint, (p ->> 'team_id')::bigint, (p ->> 'match_id')::bigint, p -> 'check_report', me)
    returning * into a;
  else
    select * into a from public.articles where id = p_id for update;
    if a.id is null then raise exception 'Không có bài %', p_id using errcode = 'P0002'; end if;
    if a.status not in ('draft', 'changes_requested') then raise exception 'Bài ở trạng thái % không sửa trực tiếp được', a.status using errcode = '22023'; end if;
    if r = 'writer' and a.created_by <> me then raise exception 'Người viết chỉ sửa bài của mình' using errcode = '42501'; end if;
    update public.articles set kind = p ->> 'kind', slug = p ->> 'slug', title = p ->> 'title', summary = coalesce(p ->> 'summary', ''), body = coalesce(p -> 'body', body), sources = coalesce(p -> 'sources', '[]'),
      seo_title = coalesce(p ->> 'seo_title', ''), seo_description = coalesce(p ->> 'seo_description', ''), noindex = coalesce((p ->> 'noindex')::boolean, false), author_id = (p ->> 'author_id')::bigint,
      category_id = (p ->> 'category_id')::bigint, competition_id = (p ->> 'competition_id')::bigint, team_id = (p ->> 'team_id')::bigint, match_id = (p ->> 'match_id')::bigint, check_report = p -> 'check_report'
    where id = p_id returning * into a;
  end if;
  insert into public.article_revisions (article_id, saved_by, snapshot) values (a.id, me, to_jsonb(a));
  return a.id;
end $$;
create or replace function public.article_transition(p_id bigint, p_to text, p_note text default '', p_at timestamptz default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid;
  r text := public.staff_role();
  a public.articles;
begin
  if p_to = 'submitted' then
    me := public.require_staff(array['owner', 'editor', 'writer'], false);
  else
    me := public.require_staff(array['owner', 'editor'], true);
  end if;
  select * into a from public.articles where id = p_id for update;
  if a.id is null then raise exception 'Không có bài %', p_id using errcode = 'P0002'; end if;
  if not ((a.status, p_to) in (('draft', 'submitted'), ('changes_requested', 'submitted'), ('submitted', 'changes_requested'), ('submitted', 'approved'),
      ('approved', 'published'), ('approved', 'changes_requested'), ('published', 'withdrawn'), ('withdrawn', 'draft'))) then
    raise exception 'Không chuyển được từ % sang %', a.status, p_to using errcode = '22023';
  end if;
  if p_to = 'submitted' and r = 'writer' and a.created_by <> me then raise exception 'Người viết chỉ gửi duyệt bài của mình' using errcode = '42501'; end if;
  if p_to = 'approved' and r = 'editor' and a.created_by = me then raise exception 'Biên tập viên không tự duyệt bài của mình' using errcode = '42501'; end if;
  if p_to in ('submitted', 'approved', 'published') and (length(trim(a.summary)) = 0 or length(trim(a.seo_title)) = 0 or length(trim(a.seo_description)) = 0 or jsonb_array_length(coalesce(a.body -> 'sections', '[]')) = 0) then
    raise exception 'Bài còn thiếu tóm tắt, tiêu đề SEO, mô tả SEO hoặc thân bài' using errcode = '22023';
  end if;
  update public.articles set status = p_to, review_note = coalesce(p_note, ''),
    reviewed_by = case when p_to in ('approved', 'changes_requested', 'published', 'withdrawn') then me else reviewed_by end,
    published_at = case when p_to = 'published' then coalesce(p_at, now()) when p_to = 'withdrawn' then published_at else published_at end
  where id = p_id;
  perform public.audit('article_' || p_to, 'article', p_id::text, jsonb_build_object('from', a.status, 'note', coalesce(p_note, '')));
  return p_to;
end $$;
drop function public.article_complete(text, text, text, jsonb);
drop function public.article_kicked_off(public.articles);
drop function public.article_check_base(bigint, jsonb);
drop table public.article_corrections;
drop table public.article_edits;
drop trigger articles_updated_at on public.articles;
create trigger articles_updated_at before update on public.articles for each row execute function public.set_updated_at();
drop function public.article_touch();
drop trigger article_slug_guard on public.articles;
drop function public.article_slug_guard();
drop table public.article_slugs;
commit;
