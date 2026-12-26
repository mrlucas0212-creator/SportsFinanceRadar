begin;
drop view public.threshold_scores;
drop function public.resolve_threshold_question(bigint);
drop function public.open_threshold_question(jsonb);
drop function public.record_threshold_probabilities(bigint, bigint, date, jsonb);
create or replace function public.keep_resolution() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'questions' then
    if old.status = 'resolved' and (new.status, new.resolved_at, new.kind, new.season_id) is distinct from (old.status, old.resolved_at, old.kind, old.season_id) then
      raise exception 'Câu hỏi % đã đóng, không đổi được', old.id using errcode = 'check_violation';
    end if;
  elsif old.happened is not null and (new.happened, new.question_id, new.team_id, new.player_id) is distinct from (old.happened, old.question_id, old.team_id, old.player_id) then
    raise exception 'Kết quả của câu hỏi % đã ghi, không đổi được', old.question_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
alter table public.questions drop column resolved_value, drop column resolved_period;
commit;
