-- Bỏ các chặng đấu loại. Câu hỏi đã có xác suất thì ở lại, và ràng buộc phải còn nhận loại của nó.
begin;
create or replace function public.resolve_season_questions(p_season_id bigint, p_winners jsonb)
returns int language plpgsql set search_path = '' as $$
declare
  v_kind text;
  v_ids bigint[];
  v_question bigint;
  v_slots int;
  v_done int := 0;
begin
  -- Trận có `round` là số: cả mùa ở giải vô địch, vòng phân hạng ở cúp. Còn một trận chưa có kết quả thì chưa đóng.
  if exists (select 1 from public.matches m where m.season_id = p_season_id and m.status not in ('finished', 'cancelled') and coalesce(m.round, '') ~ '^[0-9]+$') then
    raise exception 'Mùa % còn trận chưa có kết quả', p_season_id using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.matches m where m.season_id = p_season_id and m.status = 'finished') then
    raise exception 'Mùa % chưa có trận nào kết thúc', p_season_id using errcode = 'check_violation';
  end if;
  for v_kind in select jsonb_object_keys(p_winners) loop
    select array_agg(distinct x::bigint) into v_ids from jsonb_array_elements_text(p_winners -> v_kind) as x;
    select q.id into v_question from public.questions q where q.season_id = p_season_id and q.kind = v_kind and q.status = 'open';
    if v_question is null then raise exception 'Mùa % không có câu hỏi đang mở loại %', p_season_id, v_kind using errcode = 'no_data_found'; end if;
    select coalesce(sum((s ->> 'to_rank')::int - (s ->> 'from_rank')::int + 1), 0) into v_slots
      from public.seasons se, jsonb_array_elements(coalesce(se.rules -> 'slots', '[]'::jsonb)) as s where se.id = p_season_id and s ->> 'label_key' = v_kind;
    if coalesce(cardinality(v_ids), 0) <> v_slots or v_slots = 0 then
      raise exception 'Câu hỏi loại % cần đúng % đội theo luật giải, nhận %', v_kind, v_slots, coalesce(cardinality(v_ids), 0) using errcode = 'check_violation';
    end if;
    if exists (select unnest(v_ids) except select o.team_id from public.question_outcomes o where o.question_id = v_question) then
      raise exception 'Có đội chưa từng có xác suất trong câu hỏi loại %', v_kind using errcode = 'check_violation';
    end if;
    update public.question_outcomes o set happened = (o.team_id = any (v_ids)) where o.question_id = v_question;
    update public.questions q set status = 'resolved', resolved_at = clock_timestamp() where q.id = v_question;
    v_done := v_done + 1;
  end loop;
  return v_done;
end $$;
delete from public.questions q using public.seasons s, public.competitions c
  where s.id = q.season_id and c.id = s.competition_id and c.slug_en = 'champions-league' and q.kind in ('title', 'last16', 'quarter', 'semi', 'final')
  and not exists (select 1 from public.question_outcomes o where o.question_id = q.id);
update public.seasons s set rules = s.rules - 'knockout'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'champions-league' and s.rules is not null;
do $$ begin
  if not exists (select 1 from public.questions where kind in ('last16', 'quarter', 'semi', 'final')) then
    alter table public.questions
      drop constraint questions_kind_check,
      add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold', 'top8', 'top24'));
  end if;
end $$;
commit;
