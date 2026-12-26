grant select on public.articles, public.authors, public.kb_entries, public.kb_sources to anon;
grant insert, update, delete, truncate, references, trigger on public.prediction_score_totals to anon, authenticated;
