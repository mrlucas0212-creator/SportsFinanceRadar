import "server-only";
import { db, fail } from "./db";
import { getPredictions, getRatings } from "./football";
import type { Match } from "./football-view";
import type { Faces, Side } from "./news-view";
import { remember } from "./remember";

/**
 * Các trận gắn với bài viết, đọc đúng những trận cần dùng. Trang tin và trang bài dựng theo từng lượt xem, nên không được tải
 * cả lịch của mọi giải như trang dựng sẵn. Nguồn chưa được phép hiển thị thì trả rỗng, như `loadCompetition`.
 */
type TeamRow = { id: number; short_name: string | null; name_en: string; code: string | null; crest_url: string | null };
type Row = Match & { season: { start_date: string }; home: TeamRow; away: TeamRow };
const TEAM = "id,short_name,name_en,code,crest_url";
const side = (t: TeamRow): Side => ({ id: Number(t.id), short_name: String(t.short_name ?? t.name_en), code: t.code, crest: t.crest_url });

// Nhớ một phút: tỉ số và dự đoán chỉ đổi sau mỗi lượt nạp, mà mỗi lượt hỏi cơ sở dữ liệu làm trang chậm thêm vài phần mười giây.
const load = remember(60_000, async (key: string): Promise<{ faces: Faces; attribution: string | null }> => {
  const ids = key ? key.split(",").map(Number) : [];
  if (!db || ids.length === 0) return { faces: new Map(), attribution: null };
  const [source, rows, predictions] = await Promise.all([
    db.from("data_sources").select("attribution").eq("key", "football-data-org").eq("may_display", true).maybeSingle(),
    // Trận có hai khoá ngoại tới bảng đội, nên phải nêu tên khoá để nhúng cả hai đội trong cùng một lượt hỏi.
    db.from("matches").select(`id,round,kickoff_at,kickoff_confirmed,status,home_team_id,away_team_id,home_score,away_score,slug_vi,slug_en,season:seasons!inner(start_date),home:teams!matches_home_team_id_fkey(${TEAM}),away:teams!matches_away_team_id_fkey(${TEAM})`)
      .in("id", ids).overrideTypes<Row[], { merge: false }>(),
    getPredictions(ids),
  ]);
  if (source.error) fail("nguồn dữ liệu", source.error.message);
  if (rows.error) fail("trận gắn với bài", rows.error.message);
  if (!source.data || rows.data.length === 0) return { faces: new Map(), attribution: null };
  const faces: Faces = new Map();
  for (const { season, home, away, ...match } of rows.data) {
    const p = predictions.get(Number(match.id))?.model;
    faces.set(Number(match.id), { match, home: side(home), away: side(away), season_start: season.start_date, p: p ? { p_home: p.p_home, p_draw: p.p_draw, p_away: p.p_away } : null });
  }
  return { faces, attribution: String(source.data.attribution) };
});
export const getMatchFaces = (ids: readonly (number | null)[]) => load([...new Set(ids.filter((id) => id !== null))].sort((a, b) => a - b).join(","));

/**
 * Mọi thứ khối số liệu trong bài cần về một trận: trận và hai đội, dự đoán đã khoá, Radar Index từ hai tuần trước mùa.
 * Nhớ một phút như `load`: các số này chỉ đổi sau mỗi lượt nạp, nên lượt xem kế tiếp không phải hỏi lại cơ sở dữ liệu.
 */
export const getMatchBlock = remember(60_000, async (key: string) => {
  const id = Number(key);
  const found = (await load(key)).faces.get(id);
  if (!found) return null;
  const [predictions, ratings] = await Promise.all([
    getPredictions([id]),
    getRatings([found.home.id, found.away.id], new Date(Date.parse(found.season_start) - 14 * 86_400_000).toISOString()),
  ]);
  return { found, forecast: predictions.get(id)?.model ?? null, ratings };
});
