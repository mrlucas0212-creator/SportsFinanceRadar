-- Kho tri thức, bước hai:
--   * suggest_kb: gợi ý mục theo CHỦ ĐỀ (thẻ), khớp bất kỳ thẻ nào. CMS gọi tự động với chủ đề rút từ dữ kiện đáng nói của trận,
--     nên người viết thấy hiểu biết liên quan mà không phải gõ gì.
--   * kb_review: chủ dự án và biên tập viên duyệt hoặc đánh dấu lỗi thời một mục ngay trong CMS, có ghi tên người duyệt.
begin;

create function public.suggest_kb(p_tags text[], p_lang text default null, p_limit int default 5)
returns table (id bigint, slug text, lang text, kind text, title text, body text, tags text[], confidence text, status text, source_title text, source_authors text, source_year int, locator text, rank real)
language sql stable security invoker set search_path = '' as $$
  with want as (select distinct public.kb_fold(t) as tag from unnest(coalesce(p_tags, '{}')) t where trim(t) <> '')
  select e.id, e.slug, e.lang, e.kind, e.title, e.body, e.tags, e.confidence, e.status, s.title, s.authors, s.year, e.locator, m.hits::real as rank
  from public.kb_entries e
  cross join lateral (select count(*) as hits from want w where w.tag in (select public.kb_fold(x) from unnest(e.tags) x)) m
  left join public.kb_sources s on s.id = e.source_id
  where m.hits > 0 and e.status <> 'deprecated' and (p_lang is null or e.lang = p_lang)
  -- Nhiều chủ đề trùng hơn lên trước; rồi mục đã duyệt trước mục nháp; rồi độ tin cao trước.
  order by m.hits desc, (e.status = 'draft'), array_position(array['high', 'medium', 'low'], e.confidence), e.id
  limit least(greatest(p_limit, 1), 20)
$$;
revoke execute on function public.suggest_kb(text[], text, int) from public;
grant execute on function public.suggest_kb(text[], text, int) to anon, authenticated, service_role;

-- p_action: 'review' (nháp → đã duyệt), 'deprecate' (→ lỗi thời, đồng thời thôi công khai), 'reopen' (→ nháp).
-- Xuất bản công khai chưa làm ở đây: chờ có trang hiển thị mục cho người đọc.
create function public.kb_review(p_id bigint, p_action text) returns text
language plpgsql security definer set search_path = '' as $$
declare who text; next_status text;
begin
  if public.staff_role() is null or public.staff_role() not in ('owner', 'editor') then
    raise exception 'Chỉ chủ dự án và biên tập viên được duyệt mục kho tri thức' using errcode = '42501';
  end if;
  next_status := case p_action when 'review' then 'reviewed' when 'deprecate' then 'deprecated' when 'reopen' then 'draft' end;
  if next_status is null then raise exception 'Hành động không hợp lệ: %', p_action using errcode = '22023'; end if;
  select s.display_name into who from public.staff s where s.user_id = public.current_user_id();
  update public.kb_entries
    set status = next_status, public = false, updated_at = now(),
        reviewed_by = case when next_status = 'reviewed' then who else reviewed_by end
    where id = p_id;
  if not found then raise exception 'Không có mục %', p_id using errcode = 'P0002'; end if;
  return next_status;
end $$;
revoke execute on function public.kb_review(bigint, text) from public, anon;
grant execute on function public.kb_review(bigint, text) to authenticated;

commit;
