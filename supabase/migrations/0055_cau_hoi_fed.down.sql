-- Đã có câu hỏi Fed thì các ràng buộc cũ không nhận và cả tệp dừng, không đổi gì: xác suất đã khoá không được xoá.
begin;
drop view public.fed_scores;
drop function public.settle_fed_meetings(), public.open_fed_question(jsonb);
drop table public.fed_meetings;
drop function public.keep_fed_meeting();
create or replace function public.keep_resolution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'questions' then
    if old.status = 'resolved' and (new.status, new.resolved_at, new.kind, new.season_id, new.resolved_value, new.resolved_period)
        is distinct from (old.status, old.resolved_at, old.kind, old.season_id, old.resolved_value, old.resolved_period) then
      raise exception 'Câu hỏi % đã đóng, không đổi được', old.id using errcode = 'check_violation';
    end if;
    if old.kind = 'threshold' and (new.kind, new.indicator_id, new.closes_at, new.resolution_rule_vi, new.resolution_rule_en)
        is distinct from (old.kind, old.indicator_id, old.closes_at, old.resolution_rule_vi, old.resolution_rule_en) then
      raise exception 'Câu hỏi % đã mở, không đổi được ngày chốt hay luật', old.id using errcode = 'check_violation';
    end if;
  elsif new.threshold is distinct from old.threshold then
    raise exception 'Mốc của câu hỏi % không đổi được', old.question_id using errcode = 'check_violation';
  elsif old.happened is not null and (new.happened, new.question_id, new.team_id, new.player_id) is distinct from (old.happened, old.question_id, old.team_id, old.player_id) then
    raise exception 'Kết quả của câu hỏi % đã ghi, không đổi được', old.question_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
alter table public.question_outcomes
  drop constraint question_outcomes_check,
  drop constraint question_outcomes_unique,
  drop column move,
  add constraint question_outcomes_check check (num_nonnulls(team_id, player_id, threshold) = 1),
  add constraint question_outcomes_unique unique nulls not distinct (question_id, team_id, player_id, threshold);
alter table public.questions
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold', 'top8', 'top24', 'last16', 'quarter', 'semi', 'final')),
  drop constraint questions_domain_fields,
  add constraint questions_domain_fields check (case domain
    when 'sports' then season_id is not null and indicator_id is null and kind <> 'threshold'
    else season_id is null and kind = 'threshold'
      and num_nulls(indicator_id, closes_at, resolution_rule_vi, resolution_rule_en) = 0 end);
delete from public.model_versions where engine = 'fed_meeting';
alter table public.model_versions
  drop constraint model_versions_engine_check,
  add constraint model_versions_engine_check check (engine in ('index', 'match', 'season_sim', 'live', 'threshold'));
create or replace function public.is_displayable_indicator(p_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.indicators i join public.data_sources s on s.key = i.source_key where i.id = p_id and s.may_display)
$$;
-- Số đã nạp là bảng chỉ-thêm nên không xoá; còn số thì khoá ngoại chặn và chỉ số ở lại.
do $$ begin
  delete from public.indicators where source_key = 'nyfed' and provider_key = 'effr-target';
exception when foreign_key_violation then raise exception 'Đã nạp số cho chuỗi effr-target: gỡ cột listed sẽ làm chuỗi này hiện ra trang';
end $$;
alter table public.indicators drop column listed;
commit;
