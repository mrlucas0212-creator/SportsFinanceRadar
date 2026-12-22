-- Hoàn tác 0003. XOÁ toàn bộ dự đoán, lịch sử xác suất và luật quảng cáo. Lịch sử này không dựng lại được.
begin;
drop function if exists public.ad_allowed(text, text, text, text);
drop table if exists public.probability_history, public.question_outcomes, public.questions, public.predictions,
  public.simulation_runs, public.league_strengths, public.ratings, public.model_versions, public.method_changelog,
  public.ad_slots, public.market_policies;
drop domain if exists public.ad_category;
drop function if exists public.is_public_model(bigint);
drop function if exists public.lock_prediction();
commit;
