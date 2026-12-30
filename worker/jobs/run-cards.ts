// Vẽ thẻ ảnh chia sẻ trước khi dựng trang: ảnh vào public/the, danh sách ảnh vào lib/cards-manifest.json.
// Chỉ đọc, chỉ dùng khoá công khai. Chạy: SUPABASE_URL=... SUPABASE_ANON_KEY=... npm run cards
// Thiếu khoá hoặc lỗi đọc dữ liệu thì vẫn vẽ thẻ chung của trang: thiếu ảnh không được làm hỏng việc dựng trang.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { inForce } from "../../lib/lock-in-force.ts";
import { scoreGrid } from "../../lib/score-grid.ts";
import { cardFile, cardHash, EMPTY_MANIFEST, financeCard, inCardWindow, leagueCard, gridCard, matchCard, questionCard, siteCard, teamCard, type Card, type CardLeague, type CardManifest } from "../../lib/cards.ts";
import { standings, type Match } from "../../lib/football-view.ts";
import { TIEBREAKERS, type Tiebreaker } from "../../packages/engine/rules/league.ts";
import { LOCALES, type Locale } from "../../lib/i18n.ts";
import { CUP_NAME } from "../../lib/cup-view.ts";
import { isFeatured, LEAGUES } from "../../lib/leagues.ts";
import { buildIndicators, fromDb } from "../../lib/indicator-load.ts";
import { renderCard } from "../cards/render.ts";

const root = new URL("../../", import.meta.url);
const manifest: CardManifest = structuredClone(EMPTY_MANIFEST);
let drawn = 0;

async function draw(locale: Locale, name: string, card: Card): Promise<string> {
  const hash = cardHash(card);
  writeFileSync(new URL(`public${cardFile(locale, name, hash)}`, root), await renderCard(card));
  drawn++;
  return hash;
}

/** Khoá đọc số của engine (0056); chạy ở máy riêng thì không có, thẻ thiếu phần đó. */
const readKey = process.env.RADAR_READ_KEY ? { global: { headers: { "x-radar-key": process.env.RADAR_READ_KEY } } } : {};

async function footballCards(url: string, key: string, now: number) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, ...readKey });
  const read = async <T>(what: string, query: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> => {
    const { data, error } = await query;
    if (error || data === null) throw new Error(`không đọc được ${what}: ${error?.message ?? "rỗng"}`);
    return data;
  };
  const source = await db.from("data_sources").select("key").eq("key", "football-data-org").eq("may_display", true).maybeSingle();
  if (!source.data) return;
  // Trận có bài đã đăng thì luôn có thẻ, dù đã đá lâu: ảnh bìa và ảnh chia sẻ của bài không được mất sau vài ngày.
  const posts = await read("bài đã đăng", db.from("articles").select("match_id").eq("status", "published").not("match_id", "is", null).limit(1000));
  const written = new Set(posts.map((a) => Number(a.match_id)));
  // Champions League: thẻ của giải và của từng trận. Không có thẻ đội: trang đội nói về giải trong nước.
  const competitions: { key: CardLeague; name: Record<Locale, string>; cup?: true }[] = [...LEAGUES, { key: "champions-league", name: { vi: CUP_NAME, en: CUP_NAME }, cup: true }];
  for (const league of competitions) {
    const season = (await db.from("seasons").select("id,label,rules,competitions!inner(slug_en)").eq("competitions.slug_en", league.key).lte("start_date", new Date(now).toISOString().slice(0, 10)).order("start_date", { ascending: false }).limit(1).maybeSingle()).data;
    if (!season) continue;
    const matches = await read("lịch đấu", db.from("matches").select("id,round,kickoff_at,kickoff_confirmed,status,home_team_id,away_team_id,home_score,away_score,slug_vi,slug_en").eq("season_id", season.id).order("kickoff_at").limit(1000).overrideTypes<Match[], { merge: false }>());
    const ids = [...new Set(matches.flatMap((m) => [m.home_team_id, m.away_team_id]))].filter((id) => id !== null); // cặp đấu loại chưa bốc thăm thì chưa có đội
    if (ids.length === 0) continue;
    const teams = new Map((await read("đội bóng", db.from("teams").select("id,name_en").in("id", ids).overrideTypes<{ id: number; name_en: string }[], { merge: false }>())).map((t) => [Number(t.id), String(t.name_en)]));

    const near = matches.filter((m) => inCardWindow(m, now) || written.has(Number(m.id)));
    const locked = near.length === 0 ? [] : await read("dự đoán", db.from("predictions").select("match_id,p_home,p_draw,p_away,scoreline,reasons,locked_at,kickoff_at,match:matches!inner(kickoff_at),model:model_versions!inner(status)").eq("source", "model").in("model.status", ["primary", "retired"]).in("match_id", near.map((m) => m.id)).order("locked_at")
      .overrideTypes<{ match_id: number; p_home: number; p_draw: number; p_away: number; scoreline: { home: number; away: number; p: number }[]; reasons: { expected_goals?: { home: number; away: number } }; kickoff_at: string; match: { kickoff_at: string } }[], { merge: false }>());
    const model = new Map(inForce(locked).map((p) => [Number(p.match_id), p])); // nhiều bản khoá thì lấy bản sau cùng, như trên trang
    for (const m of near) {
      const names = { home: teams.get(m.home_team_id) ?? "", away: teams.get(m.away_team_id) ?? "" };
      if (!names.home || !names.away) continue;
      const entry: Partial<Record<Locale, string>> = {};
      for (const locale of LOCALES) entry[locale] = await draw(locale, `tran-${m.id}`, matchCard(locale, league.name[locale], m, names, model.get(Number(m.id)) ?? null));
      manifest.matches[String(m.id)] = entry;
      // Bản đồ tỉ số (ảnh bìa bài viết): chỉ khi bảng tỉ số dựng lại khớp bản đã khoá.
      const mine = model.get(Number(m.id));
      const grid = mine?.reasons?.expected_goals ? scoreGrid({ p_draw: mine.p_draw, expected: mine.reasons.expected_goals, scoreline: mine.scoreline }, 4) : null;
      if (grid) {
        const grids: Partial<Record<Locale, string>> = {};
        for (const locale of LOCALES) grids[locale] = await draw(locale, `ti-so-${m.id}`, gridCard(matchCard(locale, league.name[locale], m, names, mine!), grid));
        (manifest.grids ??= {})[String(m.id)] = grids;
      }
    }

    // Thẻ từng đội: vị trí và phong độ từ bảng xếp hạng, cùng tiêu chí với trang giải.
    const order = (season as { rules?: { tiebreakers?: unknown } | null }).rules?.tiebreakers;
    const tiebreakers = Array.isArray(order) ? order.filter((v): v is Tiebreaker => TIEBREAKERS.some((known) => known === v)) : null;
    const members = [...teams].map(([id, name]) => ({ id, slug: "", name, short_name: name }));
    for (const row of league.cup ? [] : standings(members, matches, tiebreakers)) {
      const entry: Partial<Record<Locale, string>> = {};
      for (const locale of LOCALES) {
        const card = teamCard(locale, league.name[locale], String(season.label), teams.get(row.team_id) ?? "", row);
        if (card) entry[locale] = await draw(locale, `doi-${row.team_id}`, card);
      }
      if (Object.keys(entry).length > 0) (manifest.teams ??= {})[String(row.team_id)] = entry;
    }

    const run = (await db.from("simulation_runs").select("id,iterations").eq("season_id", season.id).order("as_of", { ascending: false }).limit(1).maybeSingle()).data;
    if (!run) continue;
    const odds = await read("khả năng vô địch", db.from("probability_history").select("probability,outcome:question_outcomes!inner(team_id,question:questions!inner(id,kind,title_vi,title_en))").eq("simulation_run_id", run.id).in("outcome.question.kind", ["title", "top4", "relegation"])
      .overrideTypes<{ probability: number; outcome: { team_id: number; question: { id: number; kind: string; title_vi: string; title_en: string } } }[], { merge: false }>());
    const rows = odds.filter((o) => o.outcome.question.kind === "title").map((o) => ({ name: teams.get(Number(o.outcome.team_id)) ?? "", title: Number(o.probability) })).filter((o) => o.name);
    const entry: Partial<Record<Locale, string>> = {};
    for (const locale of LOCALES) {
      const card = leagueCard(locale, league.name[locale], String(season.label), rows);
      if (card) entry[locale] = await draw(locale, `giai-${league.key}`, card);
    }
    if (Object.keys(entry).length > 0) manifest.leagues[league.key] = entry;

    // Câu hỏi vào top 4 và xuống hạng có thẻ riêng; câu hỏi vô địch dùng thẻ của giải. Chỉ các giải có trang câu hỏi.
    if (league.cup || !isFeatured(league.key as (typeof LEAGUES)[number]["key"])) continue;
    const others = new Map(odds.filter((o) => o.outcome.question.kind !== "title").map((o) => [Number(o.outcome.question.id), o.outcome.question]));
    for (const [id, question] of others) {
      const list = odds.filter((o) => Number(o.outcome.question.id) === id).map((o) => ({ name: teams.get(Number(o.outcome.team_id)) ?? "", p: Number(o.probability) })).filter((o) => o.name);
      const cards: Partial<Record<Locale, string>> = {};
      for (const locale of LOCALES) {
        const card = questionCard(locale, locale === "vi" ? question.title_vi : question.title_en, list);
        if (card) cards[locale] = await draw(locale, `cau-hoi-${id}`, card);
      }
      if (Object.keys(cards).length > 0) (manifest.questions ??= {})[String(id)] = cards;
    }
  }
}

rmSync(new URL("public/the", root), { recursive: true, force: true });
for (const locale of LOCALES) mkdirSync(new URL(`public/the/${locale}`, root), { recursive: true });
for (const locale of LOCALES) manifest.site[locale] = await draw(locale, "trang", siteCard(locale));

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
if (url && key) {
  try {
    await footballCards(url, key, Date.now());
  } catch (error) {
    console.log(`::warning::Thẻ ảnh bóng đá dừng giữa chừng: ${error instanceof Error ? error.message : String(error)}`);
  }
  // Thẻ từng chỉ số tài chính: đọc đúng cách trang đọc, gồm cả chỉ số Sports Finance Radar tự tính.
  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, ...readKey });
    for (const item of buildIndicators(await fromDb(db), "live")) {
      const entry: Partial<Record<Locale, string>> = {};
      for (const locale of LOCALES) {
        const card = financeCard(locale, item.indicator, item.points, (item.derived?.sources ?? []).map((s) => s.name));
        if (card) entry[locale] = await draw(locale, `chi-so-${item.indicator.slug_en}`, card);
      }
      if (Object.keys(entry).length > 0) (manifest.indicators ??= {})[item.indicator.slug_en] = entry;
    }
  } catch (error) {
    console.log(`::warning::Thẻ ảnh tài chính dừng giữa chừng: ${error instanceof Error ? error.message : String(error)}`);
  }
} else console.log("Chưa nối cơ sở dữ liệu: chỉ vẽ thẻ chung của trang.");
writeFileSync(new URL("lib/cards-manifest.json", root), `${JSON.stringify(manifest)}\n`);
console.log(`Thẻ ảnh: ${drawn} ảnh, ${Object.keys(manifest.matches).length} trận, ${Object.keys(manifest.leagues).length} giải, ${Object.keys(manifest.questions ?? {}).length} câu hỏi`);
