-- Điều lệ Ligue 1 mùa 2026/27 và ba câu hỏi cả mùa, để giải này có dự báo cả mùa.
-- Nguồn: LFP, Règlement des compétitions 2026/2027 (bản 8/9/2026), điều 518 ter (départage) và 519 (accession - relégation). Đọc ngày 23/12/2026.
-- Thứ tự khi bằng điểm: hiệu số, điểm đối đầu, hiệu số đối đầu, bàn thắng, số trận thắng. Hai tiêu chí sau đó (số trận thắng sân khách,
-- điểm kỷ luật) chưa có trong engine; đội vẫn bằng nhau thì mô phỏng bốc thăm, đúng như tiêu chí cuối của điều lệ.
-- Hai đội cuối xuống thẳng. Đội thứ 16 đá hai lượt với đội thắng vòng play-off Ligue 2: mô phỏng không tính trận này,
-- nên "relegation" chỉ gồm hạng 17–18 và `playoff.relegation_rank` để trang ghi chú.
-- Ba giải còn lại (La Liga, Serie A, Bundesliga) chưa có điều lệ đọc từ nguồn chính thức nên chưa đổi.
begin;

update public.seasons s set
  rules = '{"schema_version": 1, "points": {"win": 3, "draw": 1, "loss": 0},
    "tiebreakers": ["points", "goal_diff", "head_to_head_points", "head_to_head_goal_diff", "goals_for", "wins"], "deductions": [],
    "slots": [{"label_key": "title", "from_rank": 1, "to_rank": 1}, {"label_key": "top4", "from_rank": 1, "to_rank": 4},
      {"label_key": "relegation", "from_rank": 17, "to_rank": 18}],
    "playoff": {"relegation_rank": 16}}',
  rules_source_url = 'https://www.lfp.fr/statuts-reglements', rules_verified_at = '2026-12-23'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'ligue-1' and s.label = '2026/27';

insert into public.questions (kind, season_id, slug_vi, slug_en, title_vi, title_en)
  select v.kind, s.id, v.slug_vi, v.slug_en, v.title_vi, v.title_en
  from public.seasons s join public.competitions c on c.id = s.competition_id,
    (values ('title', 'ligue-1-2026-27-vo-dich', 'ligue-1-2026-27-title', 'Đội nào vô địch Ligue 1 2026/27?', 'Who wins the 2026/27 Ligue 1?'),
      ('top4', 'ligue-1-2026-27-top-4', 'ligue-1-2026-27-top-4', 'Đội nào vào top 4 Ligue 1 2026/27?', 'Who finishes in the 2026/27 Ligue 1 top four?'),
      ('relegation', 'ligue-1-2026-27-xuong-hang', 'ligue-1-2026-27-relegation', 'Đội nào xuống thẳng từ Ligue 1 2026/27?', 'Who is relegated directly from the 2026/27 Ligue 1?')
    ) v (kind, slug_vi, slug_en, title_vi, title_en)
  where c.slug_en = 'ligue-1' and s.label = '2026/27' on conflict do nothing;

commit;
