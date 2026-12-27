-- Đã có câu hỏi lạm phát thì các ràng buộc cũ không nhận và cả tệp dừng, không đổi gì: xác suất đã khoá không được xoá.
begin;
drop view public.inflation_scores;
drop function public.settle_inflation_questions(), public.open_inflation_question(jsonb), public.inflation_figure(bigint, date);
create or replace function public.keep_resolution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'questions' then
    if old.status = 'resolved' and (new.status, new.resolved_at, new.kind, new.season_id, new.resolved_value, new.resolved_period)
        is distinct from (old.status, old.resolved_at, old.kind, old.season_id, old.resolved_value, old.resolved_period) then
      raise exception 'Câu hỏi % đã đóng, không đổi được', old.id using errcode = 'check_violation';
    end if;
    if old.kind in ('threshold', 'fed_meeting') and (new.kind, new.indicator_id, new.closes_at, new.resolution_rule_vi, new.resolution_rule_en)
        is distinct from (old.kind, old.indicator_id, old.closes_at, old.resolution_rule_vi, old.resolution_rule_en) then
      raise exception 'Câu hỏi % đã mở, không đổi được ngày chốt hay luật', old.id using errcode = 'check_violation';
    end if;
  elsif (new.threshold, new.move) is distinct from (old.threshold, old.move) then
    raise exception 'Mốc của câu hỏi % không đổi được', old.question_id using errcode = 'check_violation';
  elsif old.happened is not null and (new.happened, new.question_id, new.team_id, new.player_id) is distinct from (old.happened, old.question_id, old.team_id, old.player_id) then
    raise exception 'Kết quả của câu hỏi % đã ghi, không đổi được', old.question_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
alter table public.questions drop constraint questions_target_period, drop column target_period;
alter table public.model_versions
  drop constraint model_versions_engine_check,
  add constraint model_versions_engine_check check (engine in ('index', 'match', 'season_sim', 'live', 'threshold', 'fed_meeting'));
alter table public.questions
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold', 'top8', 'top24', 'last16', 'quarter', 'semi', 'final', 'fed_meeting')),
  drop constraint questions_domain_fields,
  add constraint questions_domain_fields check (case domain
    when 'sports' then season_id is not null and indicator_id is null and kind not in ('threshold', 'fed_meeting')
    else season_id is null and kind in ('threshold', 'fed_meeting')
      and num_nulls(indicator_id, closes_at, resolution_rule_vi, resolution_rule_en) = 0 end);
alter table public.observations disable trigger user;
delete from public.observations o using public.indicators i where i.id = o.indicator_id and i.provider_key in ('CUUR0000SA0L1E', 'LNS14000000');
alter table public.observations enable trigger user;
delete from public.indicators where provider_key in ('CUUR0000SA0L1E', 'LNS14000000');
commit;
