-- Hoàn tác 0002. XOÁ toàn bộ dữ liệu thể thao và dữ liệu thô.
begin;
drop table if exists public.matches, public.players, public.teams, public.venues, public.seasons, public.competitions,
  public.sports, public.provider_ids, public.raw_payloads, public.job_runs, public.settings;
drop function if exists public.forbid_change();
commit;
