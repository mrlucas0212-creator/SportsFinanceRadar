-- CMS: sửa bài đang đăng mà không gỡ bài, đính chính công khai, đường dẫn cũ tự chuyển hướng, chống ghi đè lẫn nhau, hẹn giờ và huỷ hẹn.
-- Chữ ký hai hàm `article_save`, `article_transition` giữ nguyên, nên trang quản trị bản cũ vẫn chạy sau khi có migration này.
begin;

-- 1. Đường dẫn cũ của bài đã từng lên web. Trang bài hỏi bảng này khi không thấy bài, rồi chuyển hướng sang đường dẫn mới.
create table public.article_slugs (
  lang text not null check (lang in ('vi', 'en')),
  slug text not null,
  article_id bigint not null references public.articles (id),
  created_at timestamptz not null default now(),
  primary key (lang, slug)
);
create index article_slugs_article_idx on public.article_slugs (article_id);

create function public.article_slug_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.article_slugs s where s.lang = new.lang and s.slug = new.slug and s.article_id <> new.id) then
    raise exception 'Đường dẫn "%" từng thuộc về một bài khác và đang chuyển hướng tới bài đó; chọn đường dẫn khác', new.slug using errcode = '23505';
  end if;
  if tg_op = 'UPDATE' and new.slug <> old.slug then
    delete from public.article_slugs s where s.lang = new.lang and s.slug = new.slug; -- đổi về đường dẫn cũ của chính bài này
    if old.published_at is not null and old.published_at <= now() then
      insert into public.article_slugs (lang, slug, article_id) values (old.lang, old.slug, old.id) on conflict (lang, slug) do nothing;
    end if;
  end if;
  return new;
end $$;
create trigger article_slug_guard before insert or update of slug on public.articles for each row execute function public.article_slug_guard();

-- 2. `updated_at` chỉ đổi khi chữ người đọc thấy thay đổi. Trước đây bấm Duyệt hay Đăng cũng làm "Cập nhật" nhảy ngày.
--    Sửa lỗi chính tả đặt cờ `cms.keep_updated_at` để giữ ngày cũ.
create function public.article_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at is not distinct from old.updated_at
     and (new.kind, new.title, new.summary, new.body, new.sources) is distinct from (old.kind, old.title, old.summary, old.body, old.sources)
     and coalesce(current_setting('cms.keep_updated_at', true), '') <> '1' then
    new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger articles_updated_at on public.articles;
create trigger articles_updated_at before update on public.articles for each row execute function public.article_touch();

-- 3. Bản sửa đang chờ của bài đang đăng: mỗi bài một bản. Người đọc vẫn thấy bản cũ cho tới khi bản sửa được đăng.
create table public.article_edits (
  article_id bigint primary key references public.articles (id),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  saved_by uuid not null,
  saved_at timestamptz not null default now()
);

-- 4. Nhật ký sửa sau khi đăng. Loại `correction` hiện công khai ở bài; hai loại kia chỉ ban biên tập thấy. Chỉ thêm.
create table public.article_corrections (
  id bigint generated always as identity primary key,
  article_id bigint not null references public.articles (id),
  kind text not null check (kind in ('typo', 'update', 'correction')),
  note text not null default '',
  made_by uuid not null,
  made_at timestamptz not null default now(),
  check (kind <> 'correction' or length(trim(note)) >= 15)
);
create index article_corrections_article_idx on public.article_corrections (article_id, made_at desc);
create trigger article_corrections_append_only before update or delete or truncate on public.article_corrections for each statement execute function public.forbid_change();

alter table public.article_slugs enable row level security;
alter table public.article_edits enable row level security;
alter table public.article_corrections enable row level security;
revoke all on public.article_slugs, public.article_edits, public.article_corrections from anon, authenticated;
revoke update, delete on public.article_corrections from service_role;
grant select on public.article_slugs, public.article_edits to authenticated;
grant select on public.article_slugs to anon;
-- Người ngoài không cần biết ai sửa: chỉ cấp các cột công khai.
grant select (id, article_id, kind, note, made_at) on public.article_corrections to anon, authenticated;

create policy article_slugs_read on public.article_slugs for select to anon, authenticated
  using (public.staff_role() is not null or exists (select 1 from public.articles a where a.id = article_id and a.status = 'published' and a.published_at <= now()));
create policy article_edits_read_staff on public.article_edits for select to authenticated using (public.staff_role() is not null);
create policy article_corrections_read on public.article_corrections for select to anon, authenticated
  using (public.staff_role() is not null or (kind = 'correction' and exists (select 1 from public.articles a where a.id = article_id and a.status = 'published' and a.published_at <= now())));

-- 5. Chống ghi đè: người lưu gửi mã lần lưu cuối mình đã thấy (`base_revision`). Có ai lưu sau đó thì từ chối.
--    Mã lỗi PT409 (PostgREST trả HTTP 409); không dùng 40001 vì PostgREST sẽ tự chạy lại giao dịch mãi, người dùng không thấy lỗi.
--    Không gửi khoá này (trang quản trị bản cũ) thì bỏ qua.
create function public.article_check_base(p_id bigint, p jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  latest bigint;
begin
  if not (p ? 'base_revision') then return; end if;
  select max(r.id) into latest from public.article_revisions r where r.article_id = p_id;
  if latest is distinct from (p ->> 'base_revision')::bigint then
    raise exception 'Bài vừa được lưu ở nơi khác sau khi bạn mở. Chép phần bạn vừa viết, mở lại bài rồi ghép vào' using errcode = 'PT409';
  end if;
end $$;

-- Bài nhận định của một trận đã tới giờ bóng lăn. Nhận định chỉ có giá trị khi viết trước trận, giống dự đoán đã khoá.
create function public.article_kicked_off(a public.articles) returns boolean
language sql stable security definer set search_path = '' as $$
  select a.kind = 'preview' and exists (select 1 from public.matches m where m.id = a.match_id and m.kickoff_at <= now())
$$;

create function public.article_complete(p_summary text, p_seo_title text, p_seo_description text, p_body jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select length(trim(coalesce(p_summary, ''))) > 0 and length(trim(coalesce(p_seo_title, ''))) > 0 and length(trim(coalesce(p_seo_description, ''))) > 0
    and jsonb_array_length(coalesce(p_body -> 'sections', '[]')) > 0
$$;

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
    perform public.article_check_base(p_id, p);
    update public.articles set kind = p ->> 'kind', slug = p ->> 'slug', title = p ->> 'title', summary = coalesce(p ->> 'summary', ''), body = coalesce(p -> 'body', body), sources = coalesce(p -> 'sources', '[]'),
      seo_title = coalesce(p ->> 'seo_title', ''), seo_description = coalesce(p ->> 'seo_description', ''), noindex = coalesce((p ->> 'noindex')::boolean, false), author_id = (p ->> 'author_id')::bigint,
      category_id = (p ->> 'category_id')::bigint, competition_id = (p ->> 'competition_id')::bigint, team_id = (p ->> 'team_id')::bigint, match_id = (p ->> 'match_id')::bigint, check_report = p -> 'check_report'
    where id = p_id returning * into a;
  end if;
  insert into public.article_revisions (article_id, saved_by, snapshot) values (a.id, me, to_jsonb(a));
  return a.id;
end $$;

-- Khác bản 0036: có huỷ hẹn (đã đăng nhưng chưa tới giờ → đã duyệt); đăng lại giữ ngày đăng gốc; không nhận giờ đăng lùi;
-- nhận định không đăng được sau giờ bóng lăn; gỡ bài thì bỏ bản sửa đang chờ (vẫn còn trong lịch sử).
create or replace function public.article_transition(p_id bigint, p_to text, p_note text default '', p_at timestamptz default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid;
  r text := public.staff_role();
  a public.articles;
  waiting boolean;
  v_at timestamptz;
begin
  if p_to = 'submitted' then
    me := public.require_staff(array['owner', 'editor', 'writer'], false);
  else
    me := public.require_staff(array['owner', 'editor'], true);
  end if;
  select * into a from public.articles where id = p_id for update;
  if a.id is null then raise exception 'Không có bài %', p_id using errcode = 'P0002'; end if;
  waiting := a.status = 'published' and a.published_at > now();
  if not ((a.status, p_to) in (('draft', 'submitted'), ('changes_requested', 'submitted'), ('submitted', 'changes_requested'), ('submitted', 'approved'),
      ('approved', 'published'), ('approved', 'changes_requested'), ('published', 'withdrawn'), ('withdrawn', 'draft')) or (waiting and p_to = 'approved')) then
    raise exception 'Không chuyển được từ % sang %', a.status, p_to using errcode = '22023';
  end if;
  if p_to = 'submitted' and r = 'writer' and a.created_by <> me then raise exception 'Người viết chỉ gửi duyệt bài của mình' using errcode = '42501'; end if;
  if p_to = 'approved' and not waiting and r = 'editor' and a.created_by = me then raise exception 'Biên tập viên không tự duyệt bài của mình' using errcode = '42501'; end if;
  if p_to in ('submitted', 'approved', 'published') and not public.article_complete(a.summary, a.seo_title, a.seo_description, a.body) then
    raise exception 'Bài còn thiếu tóm tắt, tiêu đề SEO, mô tả SEO hoặc thân bài' using errcode = '22023';
  end if;
  if p_to = 'published' then
    -- Bài từng lên web giữ ngày đăng gốc, mà giờ hẹn cũng nằm ở cột đó: không giữ được cả hai, nên chặn rõ thay vì lặng lẽ đăng ngay.
    if a.published_at is not null and p_at > now() then raise exception 'Bài từng đăng thì đăng lại ngay, không hẹn giờ được' using errcode = '22023'; end if;
    v_at := greatest(coalesce(p_at, now()), now());
    if a.kind = 'preview' and exists (select 1 from public.matches m where m.id = a.match_id and m.kickoff_at <= v_at) then
      raise exception 'Bài nhận định phải lên web trước giờ bóng lăn. Trận đã bắt đầu thì đổi loại bài sang Tường thuật hoặc Phân tích' using errcode = '22023';
    end if;
    if a.published_at is not null then v_at := a.published_at; end if; -- đăng lại sau khi gỡ: ngày đăng gốc
  end if;
  if p_to = 'withdrawn' then delete from public.article_edits where article_id = p_id; end if;
  update public.articles set status = p_to, review_note = coalesce(p_note, ''),
    reviewed_by = case when p_to in ('approved', 'changes_requested', 'published', 'withdrawn') then me else reviewed_by end,
    published_at = case when p_to = 'published' then v_at when waiting then null else published_at end,
    updated_at = case when p_to = 'published' then greatest(updated_at, v_at) when waiting then least(updated_at, now()) else updated_at end
  where id = p_id;
  perform public.audit(case when waiting and p_to = 'approved' then 'article_unscheduled' else 'article_' || p_to end, 'article', p_id::text, jsonb_build_object('from', a.status, 'note', coalesce(p_note, ''), 'at', v_at));
  return p_to;
end $$;

-- Lưu bản sửa của bài đang đăng. Bài trên web không đổi.
create function public.article_edit_save(p_id bigint, p jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_staff(array['owner', 'editor', 'writer'], false);
  a public.articles;
begin
  select * into a from public.articles where id = p_id for update;
  if a.id is null then raise exception 'Không có bài %', p_id using errcode = 'P0002'; end if;
  if a.status <> 'published' or a.published_at > now() then raise exception 'Chỉ tạo bản sửa cho bài đang hiện trên web' using errcode = '22023'; end if;
  if public.staff_role() = 'writer' and a.created_by <> me then raise exception 'Người viết chỉ sửa bài của mình' using errcode = '42501'; end if;
  perform public.article_check_base(p_id, p);
  insert into public.article_edits (article_id, payload, saved_by) values (p_id, p - 'base_revision', me)
    on conflict (article_id) do update set payload = excluded.payload, saved_by = excluded.saved_by, saved_at = now();
  insert into public.article_revisions (article_id, saved_by, snapshot) values (p_id, me, to_jsonb(a) || (p - 'base_revision') || '{"pending": true}');
  return p_id;
end $$;

create function public.article_edit_discard(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_staff(array['owner', 'editor', 'writer'], false);
  e public.article_edits;
begin
  select * into e from public.article_edits where article_id = p_id for update;
  if e.article_id is null then raise exception 'Bài % không có bản sửa đang chờ', p_id using errcode = 'P0002'; end if;
  if public.staff_role() = 'writer' and e.saved_by <> me then raise exception 'Người viết chỉ bỏ bản sửa của mình' using errcode = '42501'; end if;
  delete from public.article_edits where article_id = p_id;
  perform public.audit('article_edit_discard', 'article', p_id::text, '{}');
end $$;

-- Đưa bản sửa lên web. `typo`: lỗi chữ, giữ ngày cập nhật; `update`: bổ sung, ngày cập nhật đổi; `correction`: sửa điều đã nói sai, hiện công khai.
create function public.article_edit_apply(p_id bigint, p_kind text, p_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_staff(array['owner', 'editor'], true);
  a public.articles;
  e public.article_edits;
  p jsonb;
begin
  if p_kind is null or p_kind not in ('typo', 'update', 'correction') then raise exception 'Loại sửa không hợp lệ' using errcode = '22023'; end if;
  select * into a from public.articles where id = p_id for update;
  select * into e from public.article_edits where article_id = p_id;
  if a.id is null or e.article_id is null then raise exception 'Bài % không có bản sửa đang chờ', p_id using errcode = 'P0002'; end if;
  p := e.payload;
  if a.status <> 'published' then raise exception 'Bài không còn trên web' using errcode = '22023'; end if;
  if public.staff_role() = 'editor' and e.saved_by = me then raise exception 'Biên tập viên không tự duyệt bản sửa của mình' using errcode = '42501'; end if;
  if not public.article_ready(p -> 'check_report') then raise exception 'Bản sửa chưa qua kiểm: còn lỗi phải sửa' using errcode = '22023'; end if;
  if not public.article_complete(p ->> 'summary', p ->> 'seo_title', p ->> 'seo_description', p -> 'body') then
    raise exception 'Bản sửa còn thiếu tóm tắt, tiêu đề SEO, mô tả SEO hoặc thân bài' using errcode = '22023';
  end if;
  if p_kind = 'typo' and (p -> 'body' -> 'key_numbers') is distinct from (a.body -> 'key_numbers') then
    raise exception 'Bảng dữ kiện đã đổi nên đây không phải sửa lỗi chữ; chọn Bổ sung hoặc Đính chính' using errcode = '22023';
  end if;
  if p_kind <> 'correction' and public.article_kicked_off(a) then
    raise exception 'Trận đã bắt đầu: mọi thay đổi ở bài nhận định phải ghi thành đính chính công khai' using errcode = '22023';
  end if;
  if p_kind = 'correction' and length(trim(coalesce(p_note, ''))) < 15 then
    raise exception 'Đính chính cần ghi rõ đã sửa điều gì (ít nhất 15 ký tự); người đọc sẽ thấy dòng này' using errcode = '22023';
  end if;
  perform set_config('cms.keep_updated_at', case when p_kind = 'typo' then '1' else '' end, true);
  update public.articles set kind = p ->> 'kind', slug = p ->> 'slug', title = p ->> 'title', summary = p ->> 'summary', body = p -> 'body', sources = coalesce(p -> 'sources', '[]'),
    seo_title = p ->> 'seo_title', seo_description = p ->> 'seo_description', noindex = coalesce((p ->> 'noindex')::boolean, false), author_id = (p ->> 'author_id')::bigint,
    competition_id = (p ->> 'competition_id')::bigint, team_id = (p ->> 'team_id')::bigint, match_id = (p ->> 'match_id')::bigint, check_report = p -> 'check_report', reviewed_by = me
  where id = p_id returning * into a;
  perform set_config('cms.keep_updated_at', '', true);
  insert into public.article_corrections (article_id, kind, note, made_by) values (p_id, p_kind, trim(coalesce(p_note, '')), me);
  insert into public.article_revisions (article_id, saved_by, snapshot) values (p_id, me, to_jsonb(a));
  delete from public.article_edits where article_id = p_id;
  perform public.audit('article_edit_apply', 'article', p_id::text, jsonb_build_object('kind', p_kind, 'note', coalesce(p_note, ''), 'edit_by', e.saved_by));
end $$;

revoke all on function public.article_slug_guard(), public.article_touch(), public.article_check_base(bigint, jsonb), public.article_kicked_off(public.articles), public.article_complete(text, text, text, jsonb),
  public.article_edit_save(bigint, jsonb), public.article_edit_discard(bigint), public.article_edit_apply(bigint, text, text) from public, anon, authenticated;
grant execute on function public.article_edit_save(bigint, jsonb), public.article_edit_discard(bigint), public.article_edit_apply(bigint, text, text) to authenticated;

commit;
