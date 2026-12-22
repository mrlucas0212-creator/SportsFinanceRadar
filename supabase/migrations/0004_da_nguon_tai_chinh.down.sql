-- Hoàn tác 0004. XOÁ mọi số liệu tài chính và báo cáo theo nguồn. Sẽ báo lỗi và dừng nếu còn câu hỏi hay mô hình tài chính.
begin;
alter table public.model_versions drop constraint model_versions_engine_check,
  add constraint model_versions_engine_check check (engine in ('index', 'match', 'season_sim', 'live'));
alter table public.probability_history alter column simulation_run_id set not null;
alter table public.question_outcomes
  drop constraint question_outcomes_unique,
  drop constraint question_outcomes_check,
  drop column threshold,
  add constraint question_outcomes_check check (num_nonnulls(team_id, player_id) = 1),
  add constraint question_outcomes_question_id_team_id_player_id_key unique nulls not distinct (question_id, team_id, player_id);
alter table public.questions
  drop constraint questions_domain_fields,
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify')),
  alter column season_id set not null,
  drop column domain, drop column indicator_id, drop column closes_at, drop column resolution_rule_vi, drop column resolution_rule_en;
drop function public.ingest_observations(text, text, jsonb);
drop function public.ingest_match(text, jsonb);
drop function public.queue_review(text, text, text, text, jsonb);
drop table public.observations, public.indicators, public.entity_review_queue, public.match_reports, public.source_priorities;
drop function public.is_displayable_indicator(bigint);
alter table public.raw_payloads drop constraint raw_payloads_source_fk;
alter table public.provider_ids drop constraint provider_ids_source_fk;
drop table public.data_sources;
commit;
