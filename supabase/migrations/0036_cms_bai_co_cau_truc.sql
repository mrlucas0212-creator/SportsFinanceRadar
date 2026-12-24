-- CMS trong ứng dụng (kiến trúc bản 3, mục 8): tài khoản biên tập, tác giả, bài có cấu trúc, lịch sử sửa, nhật ký kiểm toán.
-- Quyền được ép ở đây, không chỉ ở giao diện: bảng không cấp quyền ghi cho ai; mọi thao tác ghi đi qua hàm kiểm vai trò.
begin;

-- Người đang đăng nhập, đọc từ JWT mà PostgREST gắn vào phiên. Không phụ thuộc lược đồ `auth` để kiểm thử chạy được trên Postgres trống.
create function public.current_user_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid
$$;

-- Phiên đã qua xác thực hai bước (TOTP) thì Supabase ghi `aal2` vào JWT.
create function public.has_second_factor() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') = 'aal2'
$$;

create table public.staff (
  user_id uuid primary key,
  role text not null check (role in ('owner', 'editor', 'writer', 'data')),
  display_name text not null check (length(trim(display_name)) > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Vai trò của người đang đăng nhập; null nếu không phải người của ban biên tập hoặc đã bị khoá.
create function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select s.role from public.staff s where s.user_id = public.current_user_id() and s.active
$$;

create table public.authors (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(trim(name)) > 0),
  bio_vi text not null default '',
  bio_en text not null default '',
  user_id uuid unique references public.staff (user_id)
);

create table public.articles (
  id bigint generated always as identity primary key,
  -- Bản tiếng Việt và bản tiếng Anh của cùng một bài mang chung mã nhóm; mỗi bản được viết riêng.
  translation_group uuid not null default gen_random_uuid(),
  lang text not null check (lang in ('vi', 'en')),
  kind text not null check (kind in ('preview', 'recap', 'analysis', 'explainer', 'finance')),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(trim(title)) > 0),
  summary text not null default '',
  -- Cùng hình dạng với `ArticleBody` của bộ kiểm bài: answer_box, sections, key_numbers, faq. Không có HTML tự do.
  body jsonb not null default '{"answer_box": "", "sections": [], "key_numbers": [], "faq": []}' check (jsonb_typeof(body) = 'object'),
  sources jsonb not null default '[]' check (jsonb_typeof(sources) = 'array'),
  seo_title text not null default '',
  seo_description text not null default '',
  noindex boolean not null default false,
  author_id bigint not null references public.authors (id),
  category_id bigint references public.categories (id),
  competition_id bigint references public.competitions (id),
  team_id bigint references public.teams (id),
  match_id bigint references public.matches (id),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'changes_requested', 'approved', 'published', 'withdrawn')),
  -- Kết quả lần chạy bộ kiểm gần nhất ở trang quản trị; để người duyệt và người kiểm toán xem lại.
  check_report jsonb,
  review_note text not null default '',
  created_by uuid not null,
  reviewed_by uuid,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lang, slug),
  unique (translation_group, lang),
  check (status <> 'published' or published_at is not null)
);
create index articles_published_idx on public.articles (lang, published_at desc) where status = 'published';
create index articles_match_idx on public.articles (match_id) where match_id is not null;
create index articles_team_idx on public.articles (team_id) where team_id is not null;
create trigger articles_updated_at before update on public.articles for each row execute function public.set_updated_at();

create table public.article_revisions (
  id bigint generated always as identity primary key,
  article_id bigint not null references public.articles (id),
  saved_by uuid not null,
  saved_at timestamptz not null default now(),
  snapshot jsonb not null
);
create index article_revisions_article_idx on public.article_revisions (article_id, saved_at desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid not null,
  action text not null,
  entity text not null,
  entity_id text not null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index audit_log_at_idx on public.audit_log (at desc);

create trigger article_revisions_append_only before update or delete or truncate on public.article_revisions for each statement execute function public.forbid_change();
create trigger audit_log_append_only before update or delete or truncate on public.audit_log for each statement execute function public.forbid_change();

alter table public.staff enable row level security;
alter table public.authors enable row level security;
alter table public.articles enable row level security;
alter table public.article_revisions enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.staff, public.authors, public.articles, public.article_revisions, public.audit_log from anon, authenticated;
revoke update, delete on public.article_revisions, public.audit_log from service_role;
grant select on public.authors, public.articles to anon, authenticated;
grant select on public.staff, public.article_revisions, public.audit_log to authenticated;

create policy authors_read on public.authors for select to anon, authenticated using (true);
create policy articles_read_published on public.articles for select to anon, authenticated using (status = 'published' and published_at <= now());
create policy articles_read_staff on public.articles for select to authenticated using (public.staff_role() is not null);
create policy staff_read_self on public.staff for select to authenticated using (user_id = public.current_user_id() or public.staff_role() = 'owner');
create policy article_revisions_read_staff on public.article_revisions for select to authenticated using (public.staff_role() is not null);
create policy audit_log_read_owner on public.audit_log for select to authenticated using (public.staff_role() = 'owner');

-- Chặn người không đủ vai trò. `p_strong`: thao tác cần phiên đã qua xác thực hai bước.
create function public.require_staff(p_roles text[], p_strong boolean) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  r text := public.staff_role();
begin
  if r is null or not (r = any (p_roles)) then
    raise exception 'Không đủ quyền cho thao tác này' using errcode = '42501';
  end if;
  if p_strong and not public.has_second_factor() then
    raise exception 'Thao tác này cần đăng nhập có xác thực hai bước' using errcode = '42501';
  end if;
  return public.current_user_id();
end $$;

create function public.audit(p_action text, p_entity text, p_entity_id text, p_detail jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, entity, entity_id, detail) values (public.current_user_id(), p_action, p_entity, p_entity_id, coalesce(p_detail, '{}'))
$$;

-- Chủ dự án cấp, đổi hoặc khoá vai trò. Người chủ đầu tiên được thêm bằng SQL trong Supabase Dashboard.
create function public.staff_set(p_user uuid, p_role text, p_name text, p_active boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_staff(array['owner'], true);
begin
  if p_user = me and (p_role <> 'owner' or not p_active) then
    raise exception 'Chủ dự án không tự hạ quyền hay tự khoá chính mình' using errcode = '22023';
  end if;
  insert into public.staff (user_id, role, display_name, active) values (p_user, p_role, p_name, p_active)
    on conflict (user_id) do update set role = excluded.role, display_name = excluded.display_name, active = excluded.active;
  perform public.audit('staff_set', 'staff', p_user::text, jsonb_build_object('role', p_role, 'active', p_active));
end $$;

create function public.author_save(p_id bigint, p_slug text, p_name text, p_bio_vi text, p_bio_en text, p_user uuid default null) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v bigint;
begin
  perform public.require_staff(array['owner', 'editor'], false);
  if p_id is null then
    insert into public.authors (slug, name, bio_vi, bio_en, user_id) values (p_slug, p_name, coalesce(p_bio_vi, ''), coalesce(p_bio_en, ''), p_user) returning id into v;
  else
    update public.authors set slug = p_slug, name = p_name, bio_vi = coalesce(p_bio_vi, ''), bio_en = coalesce(p_bio_en, ''), user_id = p_user where id = p_id returning id into v;
    if v is null then raise exception 'Không có tác giả %', p_id using errcode = 'P0002'; end if;
  end if;
  perform public.audit('author_save', 'author', v::text, jsonb_build_object('slug', p_slug));
  return v;
end $$;

-- Lưu bản nháp. Người viết chỉ sửa bài của mình; bài đã gửi duyệt, đã duyệt hoặc đã đăng thì không sửa trực tiếp.
create function public.article_save(p_id bigint, p jsonb) returns bigint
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

-- Chuyển trạng thái. Duyệt, đăng, gỡ cần biên tập viên hoặc chủ dự án và xác thực hai bước; biên tập viên không tự duyệt bài của mình.
create function public.article_transition(p_id bigint, p_to text, p_note text default '', p_at timestamptz default null) returns text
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

revoke all on function public.require_staff(text[], boolean), public.audit(text, text, text, jsonb), public.staff_set(uuid, text, text, boolean), public.author_save(bigint, text, text, text, text, uuid),
  public.article_save(bigint, jsonb), public.article_transition(bigint, text, text, timestamptz) from public, anon;
grant execute on function public.staff_role(), public.current_user_id(), public.has_second_factor() to anon, authenticated;
grant execute on function public.staff_set(uuid, text, text, boolean), public.author_save(bigint, text, text, text, text, uuid), public.article_save(bigint, jsonb), public.article_transition(bigint, text, text, timestamptz) to authenticated;

insert into public.authors (slug, name, bio_vi, bio_en) values
  ('ban-bien-tap', 'Ban biên tập Lucas Sport', 'Bài do ban biên tập Lucas Sport soạn từ số liệu trên trang và được người duyệt đọc trước khi đăng.', 'Written by the Lucas Sport desk from the figures on the site and read by an editor before publication.');

commit;
