-- 0052: câu hỏi "Đội nào vô địch Champions League 2026/27?" và bốn chặng trước đó, tính từ mô phỏng cả nhánh đấu loại.
-- Căn cứ: UEFA, Regulations of the UEFA Champions League 2026/27, điều 19–22 và Phụ lục B (tệp do anh Lucas gửi).
-- Mô phỏng chỉ thêm các chặng này khi điều lệ mùa có khoá `knockout`. Số đội mỗi chặng dùng để kiểm lại khi chốt câu hỏi.
begin;

alter table public.questions
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold', 'top8', 'top24', 'last16', 'quarter', 'semi', 'final'));

update public.seasons s set
  rules = s.rules || '{"knockout": {"stages": {"last16": 16, "quarter": 8, "semi": 4, "final": 2, "title": 1}}}'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'champions-league' and s.label = '2026/27' and s.rules is not null;

insert into public.questions (kind, season_id, slug_vi, slug_en, title_vi, title_en)
  select v.kind, s.id, 'champions-league-2026-27-' || v.tail_vi, 'champions-league-2026-27-' || v.tail_en, v.title_vi, v.title_en
  from public.seasons s join public.competitions c on c.id = s.competition_id,
    (values
      ('title', 'vo-dich', 'winner', 'Đội nào vô địch Champions League 2026/27?', 'Who wins the 2026/27 Champions League?'),
      ('final', 'chung-ket', 'final', 'Đội nào vào chung kết Champions League 2026/27?', 'Who reaches the 2026/27 Champions League final?'),
      ('semi', 'ban-ket', 'semi-finals', 'Đội nào vào bán kết Champions League 2026/27?', 'Who reaches the 2026/27 Champions League semi-finals?'),
      ('quarter', 'tu-ket', 'quarter-finals', 'Đội nào vào tứ kết Champions League 2026/27?', 'Who reaches the 2026/27 Champions League quarter-finals?'),
      ('last16', 'vong-1-8', 'round-of-16', 'Đội nào vào vòng 1/8 Champions League 2026/27?', 'Who reaches the 2026/27 Champions League round of 16?')
    ) as v (kind, tail_vi, tail_en, title_vi, title_en)
  where c.slug_en = 'champions-league' and s.label = '2026/27';

-- Như bản 0039, thêm một chỗ: số đội phải đúng của một chặng đấu loại lấy từ `rules.knockout.stages`.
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
    select coalesce((se.rules #>> array['knockout', 'stages', v_kind])::int,
        (select sum((s ->> 'to_rank')::int - (s ->> 'from_rank')::int + 1) from jsonb_array_elements(coalesce(se.rules -> 'slots', '[]'::jsonb)) as s where s ->> 'label_key' = v_kind), 0)
      into v_slots from public.seasons se where se.id = p_season_id;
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

commit;
