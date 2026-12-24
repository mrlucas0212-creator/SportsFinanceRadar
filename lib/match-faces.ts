import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import { getPredictions } from "./football";
import type { Match } from "./football-view";
import type { Faces, Side } from "./news-view";

/**
 * Các trận gắn với bài viết, đọc đúng những trận cần dùng. Trang tin và trang bài dựng theo từng lượt xem, nên không được tải
 * cả lịch của mọi giải như trang dựng sẵn. Nguồn chưa được phép hiển thị thì trả rỗng, như `loadCompetition`.
 */
const load = cache(async (key: string): Promise<{ faces: Faces; attribution: string | null }> => {
  const ids = key ? key.split(",").map(Number) : [];
  if (!db || ids.length === 0) return { faces: new Map(), attribution: null };
  const [source, rows, predictions] = await Promise.all([
    db.from("data_sources").select("attribution").eq("key", "football-data-org").eq("may_display", true).maybeSingle(),
    db.from("matches").select("id,round,kickoff_at,kickoff_confirmed,status,home_team_id,away_team_id,home_score,away_score,slug_vi,slug_en,season:seasons!inner(start_date)").in("id", ids)
      .overrideTypes<(Match & { season: { start_date: string } })[], { merge: false }>(),
    getPredictions(ids),
  ]);
  if (source.error) fail("nguồn dữ liệu", source.error.message);
  if (rows.error) fail("trận gắn với bài", rows.error.message);
  if (!source.data || rows.data.length === 0) return { faces: new Map(), attribution: null };
  const teams = await db.from("teams").select("id,short_name,name_en,code,crest_url").in("id", [...new Set(rows.data.flatMap((m) => [m.home_team_id, m.away_team_id]))]);
  if (teams.error) fail("đội của trận gắn với bài", teams.error.message);
  const sides = new Map<number, Side>(teams.data.map((t) => [Number(t.id), { id: Number(t.id), short_name: String(t.short_name ?? t.name_en), code: t.code ?? null, crest: t.crest_url ?? null }]));
  const faces: Faces = new Map();
  for (const { season, ...match } of rows.data) {
    const home = sides.get(Number(match.home_team_id)), away = sides.get(Number(match.away_team_id)), p = predictions.get(Number(match.id))?.model;
    if (home && away) faces.set(Number(match.id), { match, home, away, season_start: season.start_date, p: p ? { p_home: p.p_home, p_draw: p.p_draw, p_away: p.p_away } : null });
  }
  return { faces, attribution: String(source.data.attribution) };
});
export const getMatchFaces = (ids: readonly (number | null)[]) => load([...new Set(ids.filter((id) => id !== null))].sort((a, b) => a - b).join(","));
