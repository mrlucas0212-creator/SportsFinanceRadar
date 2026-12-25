-- Kho tri thức cho người viết và engine: nguồn (sách, báo cáo, bài báo, kết quả tự đo) và các mục ghi chú có dẫn nguồn.
-- Nguyên tắc:
--   * Mục là ghi chú TỰ VIẾT kèm nơi dẫn (trang, chương), không chép câu chữ của sách: thân mục bị chặn ở 1.500 ký tự.
--   * Không xoá: mục sai hoặc cũ thì chuyển sang 'deprecated' và mục mới trỏ `supersedes_id` về nó.
--   * Người đọc chỉ thấy mục đã 'published' VÀ được đánh dấu `public`. Ban biên tập thấy tất cả. Ghi chỉ qua khoá service (nạp bằng SQL) cho tới khi CMS có màn hình riêng.
--   * Tìm kiếm không cần tiện ích ngoài: gấp chữ về không dấu bằng hàm riêng, nên gõ "phong do" vẫn ra "phong độ".
begin;

create function public.kb_fold(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(lower(coalesce(t, '')),
    'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ',
    'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd')
$$;

-- Véc-tơ tìm kiếm của một mục: tiêu đề nặng nhất, rồi thẻ, rồi thân. Khai immutable để dùng được cho cột sinh tự động.
create function public.kb_tsv(title text, tags text[], body text) returns tsvector
language sql immutable parallel safe set search_path = '' as $$
  select setweight(to_tsvector('simple'::regconfig, public.kb_fold(title)), 'A') ||
         setweight(to_tsvector('simple'::regconfig, public.kb_fold(array_to_string(tags, ' '))), 'B') ||
         setweight(to_tsvector('simple'::regconfig, public.kb_fold(body)), 'C')
$$;

create table public.kb_sources (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null check (kind in ('book', 'report', 'paper', 'official', 'own')),
  title text not null check (length(trim(title)) > 0),
  authors text,
  year int check (year between 1800 and 2100),
  url text check (url is null or url ~ '^https://'),
  -- Ta được làm gì với nguồn này: ví dụ "chỉ ghi chú và dẫn nguồn", "CC0", "dữ liệu tự đo".
  licence_note text not null check (length(trim(licence_note)) > 0),
  created_at timestamptz not null default now()
);

create table public.kb_entries (
  id bigint generated always as identity primary key,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  lang text not null check (lang in ('vi', 'en')),
  kind text not null check (kind in ('rule', 'glossary', 'method', 'insight', 'history')),
  title text not null check (length(trim(title)) between 1 and 160),
  body text not null check (length(trim(body)) between 1 and 1500),
  tags text[] not null default '{}',
  source_id bigint references public.kb_sources (id),
  -- Nơi trong nguồn: "tr. 45–47", "chương 3", "mục 2.1", hoặc tên tệp kết quả với nguồn tự đo.
  locator text,
  confidence text not null default 'medium' check (confidence in ('high', 'medium', 'low')),
  status text not null default 'draft' check (status in ('draft', 'reviewed', 'published', 'deprecated')),
  public boolean not null default false,
  valid_from date, valid_to date,
  supersedes_id bigint references public.kb_entries (id),
  reviewed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  tsv tsvector generated always as (public.kb_tsv(title, tags, body)) stored,
  unique (slug, lang),
  check (valid_to is null or valid_from is null or valid_to >= valid_from),
  -- Nhận định và sự kiện lịch sử phải dẫn được nguồn và nơi trong nguồn.
  check (kind not in ('insight', 'history') or (source_id is not null and locator is not null)),
  -- Qua duyệt thì phải ghi ai duyệt.
  check (status in ('draft', 'deprecated') or reviewed_by is not null),
  check (not public or status = 'published')
);
create index kb_entries_tsv_idx on public.kb_entries using gin (tsv);
create index kb_entries_source_idx on public.kb_entries (source_id);

alter table public.kb_sources enable row level security;
alter table public.kb_entries enable row level security;
revoke all on public.kb_sources, public.kb_entries from anon, authenticated, service_role;
grant select on public.kb_sources, public.kb_entries to anon, authenticated;
grant select, insert, update on public.kb_sources, public.kb_entries to service_role;
create policy kb_entries_read_public on public.kb_entries for select to anon, authenticated using (public and status = 'published');
create policy kb_entries_read_staff on public.kb_entries for select to authenticated using (public.staff_role() is not null);
-- Nguồn chỉ hiện với người đọc khi có ít nhất một mục công khai dẫn về nó.
create policy kb_sources_read_public on public.kb_sources for select to anon, authenticated
  using (exists (select 1 from public.kb_entries e where e.source_id = kb_sources.id and e.public and e.status = 'published'));
create policy kb_sources_read_staff on public.kb_sources for select to authenticated using (public.staff_role() is not null);

-- Tìm trong kho. Chạy bằng quyền của người gọi nên RLS quyết định thấy mục nào. Mục đã lỗi thời không trả về.
-- Từ cuối được khớp theo tiền tố để gõ dở vẫn ra kết quả.
create function public.search_kb(p_query text, p_lang text default null, p_limit int default 10)
returns table (id bigint, slug text, lang text, kind text, title text, body text, tags text[], confidence text, status text, source_title text, source_authors text, source_year int, locator text, rank real)
language sql stable security invoker set search_path = '' as $$
  with q as (
    select case when w.words = '{}' then null else to_tsquery('simple'::regconfig, array_to_string(w.words[1:cardinality(w.words) - 1] || (w.words[cardinality(w.words)] || ':*'), ' & ')) end as tsq
    from (select coalesce(array(select m[1] from regexp_matches(public.kb_fold(p_query), '[a-z0-9]+', 'g') m), '{}') as words) w
  )
  select e.id, e.slug, e.lang, e.kind, e.title, e.body, e.tags, e.confidence, e.status, s.title, s.authors, s.year, e.locator, ts_rank(e.tsv, q.tsq) as rank
  from public.kb_entries e cross join q left join public.kb_sources s on s.id = e.source_id
  where q.tsq is not null and e.tsv @@ q.tsq and e.status <> 'deprecated' and (p_lang is null or e.lang = p_lang)
  order by rank desc, e.id
  limit least(greatest(p_limit, 1), 50)
$$;
revoke execute on function public.search_kb(text, text, int) from public;
grant execute on function public.search_kb(text, text, int) to anon, authenticated, service_role;

commit;
