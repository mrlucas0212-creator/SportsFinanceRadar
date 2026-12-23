-- Điều lệ La Liga và Serie A mùa 2026/27, cùng ba câu hỏi cả mùa cho mỗi giải. Đọc ngày 23/12/2026.
--
-- La Liga. Nguồn: RFEF, "Normas Reguladoras y Bases de Competición de los Campeonatos Nacionales de Liga de Primera y Segunda
-- División, temporada 2026-2027", điều 7 (3/1/0 điểm), điều 8.7 (hạng 18, 19, 20 xuống hạng), điều 10 (bằng điểm).
-- Bằng điểm: điểm đối đầu, hiệu số đối đầu, hiệu số chung, bàn thắng. Sau đó là điểm fair-play rồi một trận trên sân trung lập:
-- engine chưa có hai bước này, khi đó mô phỏng bốc thăm.
--
-- Serie A. Nguồn: FIGC, Norme Organizzative Interne (NOIF), điều 49 (20 đội, hạng 18, 19, 20 xuống hạng) và điều 51 (xếp hạng).
-- "Classifica avulsa": điểm đối đầu, hiệu số đối đầu, hiệu số chung, bàn thắng, bốc thăm.
-- Điều 51 (khoản 3, 7) còn quy định: bằng điểm ở ngôi vô địch, suất trụ hạng hoặc suất dự cúp UEFA thì đá trận quyết định (spareggio). Mô phỏng không đá trận
-- đó mà dùng thứ tự trên; `playoff.tie_decider` để trang nói rõ điều này.
--
-- Bundesliga chưa đổi: thứ tự xếp hạng nằm trong Ligastatut của DFL, trang của DFL cấm chương trình tự động.
begin;

update public.seasons s set
  rules = '{"schema_version": 1, "points": {"win": 3, "draw": 1, "loss": 0},
    "tiebreakers": ["points", "head_to_head_points", "head_to_head_goal_diff", "goal_diff", "goals_for"], "deductions": [],
    "slots": [{"label_key": "title", "from_rank": 1, "to_rank": 1}, {"label_key": "top4", "from_rank": 1, "to_rank": 4},
      {"label_key": "relegation", "from_rank": 18, "to_rank": 20}]}',
  rules_source_url = 'https://rfef.es/es/federacion/bases-de-competicion-202627', rules_verified_at = '2026-12-23'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'la-liga' and s.label = '2026/27';

update public.seasons s set
  rules = '{"schema_version": 1, "points": {"win": 3, "draw": 1, "loss": 0},
    "tiebreakers": ["points", "head_to_head_points", "head_to_head_goal_diff", "goal_diff", "goals_for"], "deductions": [],
    "slots": [{"label_key": "title", "from_rank": 1, "to_rank": 1}, {"label_key": "top4", "from_rank": 1, "to_rank": 4},
      {"label_key": "relegation", "from_rank": 18, "to_rank": 20}],
    "playoff": {"tie_decider": true}}',
  rules_source_url = 'https://www.figc.it/it/federazione/norme/norme-organizzative-interne', rules_verified_at = '2026-12-23'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'serie-a' and s.label = '2026/27';

insert into public.questions (kind, season_id, slug_vi, slug_en, title_vi, title_en)
  select v.kind, s.id, c.slug_en || '-2026-27-' || v.tail_vi, c.slug_en || '-2026-27-' || v.tail_en,
    replace(v.title_vi, '{giải}', c.name_vi), replace(v.title_en, '{league}', c.name_en)
  from public.seasons s join public.competitions c on c.id = s.competition_id,
    (values ('title', 'vo-dich', 'title', 'Đội nào vô địch {giải} 2026/27?', 'Who wins the 2026/27 {league}?'),
      ('top4', 'top-4', 'top-4', 'Đội nào vào top 4 {giải} 2026/27?', 'Who finishes in the 2026/27 {league} top four?'),
      ('relegation', 'xuong-hang', 'relegation', 'Đội nào xuống hạng từ {giải} 2026/27?', 'Who is relegated from the 2026/27 {league}?')
    ) v (kind, tail_vi, tail_en, title_vi, title_en)
  where c.slug_en in ('la-liga', 'serie-a') and s.label = '2026/27' on conflict do nothing;

commit;
