-- Nguồn sửa tỉ số sau khi dự đoán đã chấm thì điểm công bố sai mãi: bảng điểm chỉ-thêm và mỗi dự đoán chỉ chấm một lần.
-- Trước nay máy chỉ báo đỏ (score_changed) và chờ người, mà người cũng không có đường sửa.
-- Nay mỗi dự đoán có thể có nhiều bản chấm (revision 1, 2, ...). Bản cũ không bị sửa hay xoá; bảng điểm tính theo bản mới nhất.
begin;

alter table public.prediction_scores add column revision int not null default 1 check (revision >= 1);
alter table public.prediction_scores drop constraint prediction_scores_pkey, add primary key (prediction_id, revision);

-- Bản chấm đang có hiệu lực của từng dự đoán. Chạy bằng quyền người đọc, nên luật đọc của prediction_scores vẫn áp dụng.
create view public.prediction_scores_current with (security_invoker = true) as
  select distinct on (prediction_id) prediction_id, revision, outcome, home_score, away_score, brier, hit, scored_at
  from public.prediction_scores order by prediction_id, revision desc;
revoke all on public.prediction_scores_current from anon, authenticated, service_role;
grant select on public.prediction_scores_current to anon, authenticated, service_role;

create or replace view public.prediction_score_totals with (security_invoker = true) as
  select p.source, count(*)::int as scored, round(avg(s.brier), 6) as brier, round(avg(s.hit::int), 6) as hit_rate
  from public.prediction_scores_current s join public.predictions p on p.id = s.prediction_id
  group by p.source;

create or replace view public.shadow_comparison with (security_invoker = true) as
  select sm.version as shadow_version, count(*)::int as matches,
    round(avg(ps.brier), 6) as brier_primary, round(avg(ss.brier), 6) as brier_shadow,
    -- Dương là bản bóng tốt hơn. Sai số chuẩn của trung bình chênh lệch ghép cặp; rỗng khi mới có một trận.
    round(avg(ps.brier - ss.brier), 6) as shadow_better_by,
    round((stddev_samp(ps.brier - ss.brier) / sqrt(count(*)))::numeric, 6) as standard_error
  from public.predictions s
  join public.model_versions sm on sm.id = s.model_version_id and sm.status = 'shadow'
  join public.prediction_scores_current ss on ss.prediction_id = s.id
  join public.predictions p on p.match_id = s.match_id and p.source = 'model'
  join public.model_versions pm on pm.id = p.model_version_id and pm.status = 'primary'
  join public.prediction_scores_current ps on ps.prediction_id = p.id
  group by sm.version;

create or replace function public.score_predictions() returns int
language plpgsql set search_path = '' as $$
declare
  n int;
begin
  insert into public.prediction_scores (prediction_id, outcome, home_score, away_score, brier, hit, revision)
  select p.id, o.outcome, r.home, r.away,
    round(power(p.p_home - (o.outcome = 'home')::int, 2) + power(coalesce(p.p_draw, 0) - (o.outcome = 'draw')::int, 2)
      + power(p.p_away - (o.outcome = 'away')::int, 2), 6),
    (case o.outcome when 'home' then p.p_home when 'draw' then coalesce(p.p_draw, 0) else p.p_away end)
      >= greatest(p.p_home, coalesce(p.p_draw, 0), p.p_away),
    coalesce(c.revision, 0) + 1
  from public.predictions p
  -- Khoá trước giờ bóng lăn thật, và còn hiệu lực với giờ đó.
  join public.matches m on m.id = p.match_id and m.status = 'finished' and m.home_score is not null
    and p.locked_at < m.kickoff_at and public.lock_in_force(p.kickoff_at, m.kickoff_at)
  cross join lateral (select coalesce((m.extra #>> '{score_90,home}')::int, m.home_score) as home,
                             coalesce((m.extra #>> '{score_90,away}')::int, m.away_score) as away) r
  cross join lateral (select case when r.home > r.away then 'home' when r.home = r.away then 'draw' else 'away' end as outcome) o
  left join public.prediction_scores_current c on c.prediction_id = p.id
  -- Chưa chấm, hoặc đã chấm theo một tỉ số mà nguồn sửa sau đó: thêm một bản chấm mới, bản cũ còn nguyên.
  where (c.prediction_id is null or c.home_score <> r.home or c.away_score <> r.away)
    -- Trận dời nhiều lần có thể có hai bản cùng còn hiệu lực: chỉ chấm bản khoá sau.
    and not exists (select 1 from public.predictions q where q.match_id = p.match_id and q.source = p.source
      and q.model_version_id is not distinct from p.model_version_id and q.id > p.id
      and q.locked_at < m.kickoff_at and public.lock_in_force(q.kickoff_at, m.kickoff_at));
  get diagnostics n = row_count;
  return n;
end $$;

commit;
