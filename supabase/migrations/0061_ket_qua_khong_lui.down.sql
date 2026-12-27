-- Hoàn tác 0061. Các dòng "refused" đã ghi bị xoá theo, vì luật cũ của bảng không nhận loại này.
begin;
drop function public.season_trend(bigint, text, bigint[]);
drop trigger matches_keep_result on public.matches;
drop function public.keep_match_result();
delete from public.match_revisions where kind = 'refused';
alter table public.match_revisions drop constraint match_revisions_kind_check,
  add constraint match_revisions_kind_check check (kind in ('result', 'kickoff'));
commit;
