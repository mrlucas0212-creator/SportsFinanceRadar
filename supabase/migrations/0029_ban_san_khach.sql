-- Bổ sung tiêu chí bàn sân khách vào thứ tự xếp hạng khi bằng điểm, đúng điều lệ đã đọc ở 0008 và 0021 (lúc đó engine chưa có).
-- Ngoại hạng Anh: sau điểm đối đầu là bàn sân khách trong các trận đối đầu.
-- Bundesliga (§ 2 khoản 3 SpOL): sau tổng tỉ số hai lượt đối đầu là bàn sân khách khi đối đầu, rồi tổng bàn sân khách.
-- Trận quyết định trên sân trung lập vẫn chưa có: tới đó hai đội cùng hạng trên trang, mô phỏng thì bốc thăm.
-- Chạy sau khi mã đọc được hai tiêu chí mới đã lên trang (worker từ chối tiêu chí lạ).
begin;

update public.seasons s set rules = jsonb_set(s.rules, '{tiebreakers}',
    '["points", "goal_diff", "goals_for", "head_to_head_points", "head_to_head_away_goals"]')
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'premier-league' and s.label = '2026/27' and s.rules is not null;

update public.seasons s set rules = jsonb_set(s.rules, '{tiebreakers}',
    '["points", "goal_diff", "goals_for", "head_to_head_goal_diff", "head_to_head_away_goals", "away_goals"]')
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'bundesliga' and s.label = '2026/27' and s.rules is not null;

commit;
