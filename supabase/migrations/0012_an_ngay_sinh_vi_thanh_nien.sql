-- 0012: ngày sinh của cầu thủ chưa đủ 18 tuổi không còn đọc được qua API công khai; dọn hai điểm từ đợt audit 22/12/2026.
begin;

-- 1. Trước đây quy tắc "dưới 18 tuổi chỉ hiện tuổi" chỉ nằm ở mã trang, còn ai gọi API cũng đọc được cột birth_date.
--    Giờ người ngoài không đọc được cột đó trên bảng; ngày sinh đi qua một view đã lọc.
revoke select on public.players from anon, authenticated;
grant select (id, slug, full_name, known_as_vi, known_as_en, birth_date_precision, birth_date_source, nationality, position, created_at, updated_at)
  on public.players to anon, authenticated;

-- View chạy bằng quyền của chủ (không đặt security_invoker) vì người đọc không còn quyền trên cột gốc. Nó chỉ lộ:
-- ngày sinh của người đã đủ 18 tuổi, hoặc số tuổi của người chưa đủ. "Hôm nay" tính theo giờ Việt Nam như trên trang.
create view public.player_births as
  select p.id as player_id,
    case when a.years >= 18 then p.birth_date end as birth_date,
    case when a.years < 18 then a.years end as minor_age
  from public.players p
  cross join lateral (select extract(year from age((now() at time zone 'Asia/Ho_Chi_Minh')::date, p.birth_date))::int as years) a
  where p.birth_date is not null;
revoke all on public.player_births from anon, authenticated, service_role;
grant select on public.player_births to anon, authenticated, service_role;

-- 2. Trận bị dời sau khi đã khoá dự đoán: dự đoán cũ nói về một ngày khác, không chấm nó với kết quả của ngày đá lại.
create or replace function public.score_predictions() returns int
language plpgsql set search_path = '' as $$
declare
  n int;
begin
  insert into public.prediction_scores (prediction_id, outcome, home_score, away_score, brier, hit)
  select p.id, o.outcome, m.home_score, m.away_score,
    round(power(p.p_home - (o.outcome = 'home')::int, 2) + power(coalesce(p.p_draw, 0) - (o.outcome = 'draw')::int, 2)
      + power(p.p_away - (o.outcome = 'away')::int, 2), 6),
    (case o.outcome when 'home' then p.p_home when 'draw' then coalesce(p.p_draw, 0) else p.p_away end)
      >= greatest(p.p_home, coalesce(p.p_draw, 0), p.p_away)
  from public.predictions p
  join public.matches m on m.id = p.match_id and m.status = 'finished' and m.home_score is not null and m.kickoff_at = p.kickoff_at
  cross join lateral (select case when m.home_score > m.away_score then 'home' when m.home_score = m.away_score then 'draw' else 'away' end as outcome) o
  where not exists (select 1 from public.prediction_scores s where s.prediction_id = p.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- 3. Hai bảng của 0010 và 0011 thiếu bước thu hồi mọi quyền mặc định của service_role (0003 có). Trigger vẫn chặn sửa xoá,
--    đây là cho nhất quán: service_role chỉ còn đọc và thêm.
revoke all on public.prediction_scores, public.match_stakes from service_role;
grant select, insert on public.prediction_scores, public.match_stakes to service_role;

commit;
