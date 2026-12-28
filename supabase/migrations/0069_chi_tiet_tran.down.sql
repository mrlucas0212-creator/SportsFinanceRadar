begin;
drop function if exists public.detail_save(text, text, bigint, jsonb), public.detail_next(text), public.detail_plan(timestamptz), public.live_key_ok(text);
drop table if exists public.detail_calls, public.match_details, public.detail_leagues;
delete from public.provider_ids where provider = 'highlightly';
delete from public.data_sources where key = 'highlightly';
commit;
