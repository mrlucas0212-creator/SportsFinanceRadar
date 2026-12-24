-- Đóng câu hỏi cả mùa khi phần giải liên quan đã đá xong, rồi chấm mọi xác suất đã ghi cho câu hỏi đó.
-- Worker tính bảng xếp hạng cuối bằng bộ luật của giải và gửi danh sách đội đạt; hàm này kiểm lại rồi mới ghi.
-- Kết quả đã ghi thì không sửa được qua API. Sửa sai phải bằng một migration mới, có ghi lý do.
begin;

alter table public.questions add column resolved_at timestamptz;
alter table public.questions add constraint questions_resolved_check check ((status = 'resolved') = (resolved_at is not null));

-- Bundesliga: đội thứ 16 đá play-off, mô phỏng và việc chấm chỉ tính hai đội xuống thẳng. Tên câu hỏi nói đúng điều đó, như Ligue 1.
update public.questions set title_vi = replace(title_vi, 'xuống hạng từ Bundesliga', 'xuống thẳng từ Bundesliga'),
  title_en = replace(title_en, 'Who is relegated from the 2026/27 Bundesliga', 'Who is relegated directly from the 2026/27 Bundesliga')
  where kind = 'relegation' and title_vi like '%xuống hạng từ Bundesliga%';

create function public.keep_resolution() returns trigger language plpgsql set search_path = '' as $$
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
create trigger questions_keep_resolution before update on public.questions for each row execute function public.keep_resolution();
create trigger question_outcomes_keep_resolution before update on public.question_outcomes for each row execute function public.keep_resolution();

-- p_winners: {"title": [mã đội], "top4": [...], ...}. Trả về số câu hỏi vừa đóng.
create function public.resolve_season_questions(p_season_id bigint, p_winners jsonb)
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
revoke execute on function public.resolve_season_questions(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.resolve_season_questions(bigint, jsonb) to service_role;
revoke execute on function public.keep_resolution() from public, anon, authenticated;

-- Điểm của từng lần mô phỏng trên từng câu hỏi đã đóng. Brier = trung bình (xác suất − kết quả)²; càng thấp càng tốt.
-- brier_base = điểm của người đoán mọi đội ngang nhau. recomputed = lần tính lại sau, không phải con số đã công bố lúc đó.
create view public.question_scores with (security_invoker = true) as
  select q.id as question_id, q.season_id, q.kind, h.model_version_id, h.simulation_run_id, h.as_of,
    (r.created_at > h.as_of + interval '1 day') as recomputed,
    count(*)::int as outcomes,
    round(avg(power(h.probability - o.happened::int, 2)), 6) as brier,
    round(avg(o.happened::int) * (1 - avg(o.happened::int)), 6) as brier_base
  from public.questions q
  join public.question_outcomes o on o.question_id = q.id and o.happened is not null
  join public.probability_history h on h.outcome_id = o.id
  join public.simulation_runs r on r.id = h.simulation_run_id
  where q.status = 'resolved'
  group by q.id, h.model_version_id, h.simulation_run_id, h.as_of, r.created_at;
revoke all on public.question_scores from anon, authenticated, service_role;
grant select on public.question_scores to anon, authenticated, service_role;
commit;
