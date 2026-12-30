-- Trả `author_save` về bản 0036. Không mở lại `audit` và `require_staff`: đó là lỗ hổng, không phải tính năng.
begin;
create or replace function public.author_save(p_id bigint, p_slug text, p_name text, p_bio_vi text, p_bio_en text, p_user uuid default null) returns bigint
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
commit;
