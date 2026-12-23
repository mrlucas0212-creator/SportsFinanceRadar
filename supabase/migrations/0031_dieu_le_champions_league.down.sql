begin;
update public.seasons s set rules = null, rules_source_url = null, rules_verified_at = null
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'champions-league';
commit;
