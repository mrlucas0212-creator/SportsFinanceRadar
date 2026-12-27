-- Hoàn tác 0062: sổ đính chính lại chỉ worker đọc.
begin;
drop policy match_revisions_read on public.match_revisions;
revoke select on public.match_revisions from anon, authenticated;
commit;
