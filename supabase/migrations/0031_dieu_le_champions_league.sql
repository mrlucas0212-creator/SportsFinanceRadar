-- Điều lệ vòng phân hạng Champions League 2026/27, để trang giải xếp đúng bảng 36 đội. Đọc ngày 23/12/2026.
--
-- Nguồn: UEFA, "Regulations of the UEFA Champions League, 2026/27 Season"; tệp do anh Lucas tải từ UEFA và gửi.
-- Điều 17.03: 3/1/0 điểm, một bảng chung 36 đội. Điều 17.04: hạng 1–8 vào thẳng vòng 1/8, hạng 9–24 đá play-off, hạng 25–36 bị loại.
-- Điều 18.01: bằng điểm thì xét hiệu số, bàn thắng, bàn sân khách, số trận thắng, số trận thắng sân khách, tổng điểm của các đối thủ,
-- tổng hiệu số của các đối thủ, tổng bàn thắng của các đối thủ, rồi điểm kỷ luật và hệ số câu lạc bộ. Hai tiêu chí cuối chưa có dữ liệu:
-- tới đó hai đội cùng hạng trên trang.
-- `slots` để rỗng có chủ ý: giải này chỉ gom dữ liệu, không có câu hỏi cả mùa và không mô phỏng. Ba vùng của bảng nằm ở `league_phase`.
begin;

update public.seasons s set
  rules = '{"schema_version": 1, "points": {"win": 3, "draw": 1, "loss": 0},
    "tiebreakers": ["points", "goal_diff", "goals_for", "away_goals", "wins", "away_wins", "opponent_points", "opponent_goal_diff", "opponent_goals_for"],
    "deductions": [], "slots": [], "league_phase": {"teams": 36, "matches_each": 8, "direct_to_rank": 8, "playoff_to_rank": 24}}',
  rules_source_url = 'https://documents.uefa.com', rules_verified_at = '2026-12-23'
  from public.competitions c where c.id = s.competition_id and c.slug_en = 'champions-league' and s.label = '2026/27';

commit;
