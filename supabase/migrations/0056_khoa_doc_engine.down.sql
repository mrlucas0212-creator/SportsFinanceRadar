do $$
declare t text;
begin
  foreach t in array array['ratings', 'shared_ratings', 'match_expectations', 'probability_history', 'simulation_summaries', 'match_stakes'] loop
    execute format('alter policy %I on public.%I using (public.is_public_model(model_version_id))', t || '_read', t);
  end loop;
end $$;
drop function public.may_read_engine();
drop function public.set_web_key(text);
drop table public.web_key;
