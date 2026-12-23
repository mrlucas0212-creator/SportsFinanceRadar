-- 0033: cơ hội vào tốp 8 và tốp 24 ở vòng phân hạng Champions League 2026/27.
-- Khai báo hai suất trong điều lệ (điều 17–19, đã đọc ở 0031) và hai câu hỏi để lần mô phỏng có chỗ ghi.
-- Mô phỏng chỉ chạy khi mô hình bản chính đã được kiểm trên trận cúp (model_versions.backtest.cup).
begin;

alter table public.questions
  drop constraint questions_kind_check,
  add constraint questions_kind_check check (kind in ('title', 'top4', 'relegation', 'top_scorer', 'qualify', 'threshold', 'top8', 'top24'));

update public.seasons s set
  rules = jsonb_set(s.rules, '{slots}', '[{"label_key": "top8", "from_rank": 1, "to_rank": 8}, {"label_key": "top24", "from_rank": 1, "to_rank": 24}]')
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'champions-league' and s.label = '2026/27' and s.rules is not null;

insert into public.questions (kind, season_id, slug_vi, slug_en, title_vi, title_en)
  select v.kind, s.id, 'champions-league-2026-27-' || v.tail_vi, 'champions-league-2026-27-' || v.tail_en, v.title_vi, v.title_en
  from public.seasons s join public.competitions c on c.id = s.competition_id,
    (values ('top8', 'top-8', 'top-8', 'Đội nào vào thẳng vòng 1/8 Champions League 2026/27?', 'Who goes straight to the 2026/27 Champions League round of 16?'),
      ('top24', 'top-24', 'top-24', 'Đội nào qua vòng phân hạng Champions League 2026/27?', 'Who gets through the 2026/27 Champions League league phase?')
    ) as v (kind, tail_vi, tail_en, title_vi, title_en)
  where c.slug_en = 'champions-league' and s.label = '2026/27';

commit;
