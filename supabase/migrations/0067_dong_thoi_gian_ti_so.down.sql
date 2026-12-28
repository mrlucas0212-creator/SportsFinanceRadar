-- Hoàn tác 0067. Mất các mốc đã ghi; tỉ số trong `matches` không đổi.
begin;
drop trigger matches_note_moment on public.matches;
drop function public.note_match_moment();
drop table public.match_moments;
commit;
