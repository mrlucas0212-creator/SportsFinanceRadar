-- Khách và người đăng nhập đọc được số trên trang, không đọc được số nội bộ của engine; việc nạp vẫn đọc đủ.
do $$
declare
  x record; r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    for x in select * from (values ('match_expectations', 'home_rating'), ('match_expectations', 'away_rating'), ('simulation_runs', 'seed'), ('simulation_runs', 'inputs_hash'), ('ratings', 'delta'), ('ratings', 'delta_cause'), ('league_strengths', 'strength')) v (t, c) loop
      assert not has_column_privilege(r, 'public.' || x.t, x.c, 'SELECT'), r || ' đọc được ' || x.t || '.' || x.c;
      assert has_column_privilege('service_role', 'public.' || x.t, x.c, 'SELECT'), 'việc nạp mất ' || x.t || '.' || x.c;
    end loop;
  end loop;
end $$;
begin;
set local role anon;
select match_id, p_home, p_draw, p_away from public.match_expectations limit 1;
select id, as_of, iterations from public.simulation_runs limit 1;
select team_id, as_of, rating, rank_in_competition from public.ratings limit 1;
select h.probability from public.probability_history h join public.simulation_runs r on r.id = h.simulation_run_id limit 1;
select s.rank_points from public.simulation_summaries s join public.simulation_runs r on r.id = s.simulation_run_id limit 1;
select * from public.match_stakes limit 1;
rollback;
