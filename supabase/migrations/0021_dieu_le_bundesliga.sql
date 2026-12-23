-- Điều lệ Bundesliga mùa 2026/27, cùng ba câu hỏi cả mùa. Đọc ngày 23/12/2026.
--
-- Nguồn: DFL, "Spielordnung (SpOL)", bản ngày 04/12/2026, do anh Lucas tải từ trang DFL và gửi (trang đó cấm chương trình tự động).
-- § 2 khoản 3: 3/1/0 điểm; bằng điểm thì xét hiệu số, bàn thắng, tổng tỉ số hai lượt đối đầu, bàn sân khách khi đối đầu,
-- tổng bàn sân khách, cuối cùng là một trận trên sân trung lập. Engine chưa có bàn sân khách và trận quyết định: tới đó thì bốc thăm.
-- § 3 khoản 2: hai đội cuối xuống hạng; đội thứ ba từ dưới lên đá hai lượt với đội hạng ba giải hạng hai.
begin;

update public.seasons s set
  rules = '{"schema_version": 1, "points": {"win": 3, "draw": 1, "loss": 0},
    "tiebreakers": ["points", "goal_diff", "goals_for", "head_to_head_goal_diff"], "deductions": [],
    "slots": [{"label_key": "title", "from_rank": 1, "to_rank": 1}, {"label_key": "top4", "from_rank": 1, "to_rank": 4},
      {"label_key": "relegation", "from_rank": 17, "to_rank": 18}],
    "playoff": {"relegation_rank": 16}}',
  rules_source_url = 'https://www.bundesliga-gruppe.de/ueber-uns/statuten', rules_verified_at = '2026-12-23'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'bundesliga' and s.label = '2026/27';

insert into public.questions (kind, season_id, slug_vi, slug_en, title_vi, title_en)
  select v.kind, s.id, c.slug_en || '-2026-27-' || v.tail_vi, c.slug_en || '-2026-27-' || v.tail_en,
    replace(v.title_vi, '{giải}', c.name_vi), replace(v.title_en, '{league}', c.name_en)
  from public.seasons s join public.competitions c on c.id = s.competition_id,
    (values ('title', 'vo-dich', 'title', 'Đội nào vô địch {giải} 2026/27?', 'Who wins the 2026/27 {league}?'),
      ('top4', 'top-4', 'top-4', 'Đội nào vào top 4 {giải} 2026/27?', 'Who finishes in the 2026/27 {league} top four?'),
      ('relegation', 'xuong-hang', 'relegation', 'Đội nào xuống hạng từ {giải} 2026/27?', 'Who is relegated from the 2026/27 {league}?')
    ) v (kind, tail_vi, tail_en, title_vi, title_en)
  where c.slug_en = 'bundesliga' and s.label = '2026/27' on conflict do nothing;

commit;
