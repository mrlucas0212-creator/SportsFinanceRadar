begin;
drop function public.record_data_issues(bigint, jsonb);
drop table public.data_issues;
drop trigger matches_note_revision on public.matches;
drop function public.note_match_revision();
drop table public.match_revisions;
commit;
