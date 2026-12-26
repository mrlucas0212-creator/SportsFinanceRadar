begin;
drop function public.live_update(text, text, jsonb);
drop function public.set_live_key(text);
drop table public.live_key;
commit;
