begin;

update public.seasons s set rules = jsonb_set(s.rules, '{tiebreakers}', '["points", "goal_diff", "goals_for", "head_to_head_points"]')
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'premier-league' and s.label = '2026/27' and s.rules is not null;

update public.seasons s set rules = jsonb_set(s.rules, '{tiebreakers}', '["points", "goal_diff", "goals_for", "head_to_head_goal_diff"]')
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'bundesliga' and s.label = '2026/27' and s.rules is not null;

commit;
