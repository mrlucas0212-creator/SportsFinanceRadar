-- 1. Trận đã có kết quả không quay lại "chưa đá" hay "đang đá" chỉ vì nguồn trả nhầm (26/12/2026: bốn lần trong một đêm, một lần đã làm
--    mất kết quả một trận và một lượt dự báo mùa tính thiếu trận đó). Luật nằm ở cơ sở dữ liệu nên không đường ghi nào lọt.
--    Vẫn cho: sửa tỉ số của trận đã xong, hoãn, huỷ, và đá lại (giờ đá mới ở tương lai). Mỗi lần từ chối ghi một dòng vào match_revisions.
-- 2. season_trend(): xác suất cả mùa theo thời gian, mỗi đội mỗi ngày một điểm (lượt tính cuối ngày). Trang đang lấy 1.000 dòng mới nhất
--    của mọi lượt tính, nên tới khoảng tháng 3 biểu đồ sẽ mất phần đầu mùa.
begin;

alter table public.match_revisions drop constraint match_revisions_kind_check,
  add constraint match_revisions_kind_check check (kind in ('result', 'kickoff', 'refused'));

create function public.keep_match_result() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'finished' and (new.status in ('live', 'halftime') or (new.status = 'scheduled' and new.kickoff_at <= now())) then
    -- Nguồn có thể nhầm nhiều giờ liền: mỗi trận mỗi ngày chỉ ghi một dòng.
    if not exists (select 1 from public.match_revisions r where r.match_id = old.id and r.kind = 'refused' and r.changed_at > now() - interval '1 day') then
      insert into public.match_revisions (match_id, kind, old_status, new_status, old_home_score, old_away_score, new_home_score, new_away_score, old_kickoff_at, new_kickoff_at)
        values (old.id, 'refused', old.status, new.status, old.home_score, old.away_score, new.home_score, new.away_score, old.kickoff_at, new.kickoff_at);
    end if;
    return old; -- giữ nguyên cả dòng: đã nhầm trạng thái thì các trường khác của lượt này cũng không đáng tin
  end if;
  return new;
end $$;
revoke execute on function public.keep_match_result() from public, anon, authenticated;
create trigger matches_keep_result before update of status on public.matches
  for each row execute function public.keep_match_result();

-- Chạy bằng quyền người gọi: luật đọc của probability_history (khoá đọc, phiên bản công khai) vẫn áp dụng.
create function public.season_trend(p_season_id bigint, p_kind text, p_team_ids bigint[])
returns table (team_id bigint, as_of timestamptz, created_at timestamptz, probability numeric)
language sql stable set search_path = '' as $$
  select distinct on (o.team_id, (h.as_of at time zone 'UTC')::date) o.team_id, h.as_of, h.created_at, h.probability
  from public.questions q
  join public.question_outcomes o on o.question_id = q.id
  join public.probability_history h on h.outcome_id = o.id
  where q.season_id = p_season_id and q.kind = p_kind and o.team_id = any (p_team_ids) and cardinality(p_team_ids) <= 20
  order by o.team_id, (h.as_of at time zone 'UTC')::date, h.as_of desc, h.id desc
$$;
revoke execute on function public.season_trend(bigint, text, bigint[]) from public;
grant execute on function public.season_trend(bigint, text, bigint[]) to anon, authenticated, service_role;

commit;
