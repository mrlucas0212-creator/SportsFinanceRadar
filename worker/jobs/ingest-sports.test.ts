import assert from "node:assert/strict";
import { test } from "node:test";
import type { MarginLeague } from "../../packages/engine/match/margin-leagues.ts";
import type { SportGame, SportsApi } from "../ingest/highlightly/sports.ts";
import { currentPart, ingestSports, radar, record, type DbGame, type League, type SportsStore, withoutPreseason, rowTeams, sameRecord } from "./ingest-sports.ts";

const NOW = Date.parse("2026-12-28T12:00:00Z"), H = 3_600_000;
const MODEL: MarginLeague = { version: 1, draws: false, params: { home: 2, noise: 12, start_sd: 6, carry: 0.6, drift: 0.01, cap: 40 }, test: { games: 1, hit: 1, base_hit: 1, brier: 0, base: 0 } };
const at = (h: number) => new Date(NOW + h * H).toISOString();
const g = (id: number, home: number, away: number, h: number, score: [number, number] | null, season = 2026): DbGame => ({ id, season, provider_key: `g${id}`, home_team_id: home, away_team_id: away, starts_at: at(h), status: score ? "finished" : "scheduled", home_score: score?.[0] ?? null, away_score: score?.[1] ?? null });

test("chỉ khoá trận trong 48 giờ, chưa bắt đầu, hai đội đã có đủ trận", () => {
  const done = Array.from({ length: 6 }, (_, i) => g(i + 1, i % 2 ? 1 : 2, i % 2 ? 2 : 1, -300 + i * 24, i % 2 ? [110, 90] : [92, 108]));
  const { next, ratings } = radar([...done, g(20, 1, 2, 20, null), g(21, 1, 2, 60, null), g(22, 1, 3, 20, null), g(23, 1, 2, -1, null)], MODEL, NOW);
  assert.deepEqual(next.map((p) => p.game_id), [20]);
  assert.ok(next[0]!.home > 0.8 && Math.abs(next[0]!.home + next[0]!.draw + next[0]!.away - 1) < 1e-9 && ratings.get(1)!.value > 0);
});

test("chấm bảng công khai", () => {
  const p = { game_id: 1, version: 1, home: 0.7, draw: 0, away: 0.3, margin: 5 };
  assert.deepEqual(record([{ ...p, home_score: 9, away_score: 1 }, { ...p, home_score: 1, away_score: 9 }]), { n: 2, hit: 1, brier: 0.58 });
  assert.equal(record([]), null);
});

test("nguồn trộn hai mùa: giữ phần sau quãng nghỉ dài", () => {
  const s = (h: number) => ({ at: at(h) }) as SportGame;
  assert.equal(currentPart([s(-24 * 300), s(-24 * 290), s(-24 * 20), s(-24 * 10)], NOW).length, 2);
});

function fake(leagues: League[]) {
  const log: string[] = [];
  const store: SportsStore = {
    leagues: async () => leagues, due: async () => [{ league_id: 1, starts_at: at(-2) }],
    save: async (l, y, games) => { log.push(`save ${l.slug} ${y} ${games.length}`); return new Map([["a", 1], ["b", 2]]); },
    teamIds: async () => new Map(), games: async () => [], update: async (id, c) => { log.push(`update ${id} ${Object.keys(c).join()}`); }, predicted: async () => new Set(), lock: async () => {}, scored: async () => [], power: async () => {}, retire: async (id, y, keep) => { log.push(`retire ${id} ${y} ${keep.size}`); return 0; },
  };
  return { store, log };
}
const league = (id: number, slug: string, more: Partial<League> = {}): League => ({ id, slug, sport: "basketball", api: "basketball", api_query: "leagueId=1", season: 2026, history: [], refreshed_at: at(-1), ...more });
const sg = (h: number, done: boolean): SportGame => ({ key: `k${h}`, home: { key: "a", name: "A", short: null }, away: { key: "b", name: "B", short: null }, at: at(h), status: done ? "finished" : "scheduled", round: null, hs: done ? 9 : null, as: done ? 1 : null, periods: [], note: null });

test("giải đang có trận chỉ hỏi theo ngày; giải lâu chưa nạp thì nạp cả mùa; một giải hỏng không làm hỏng giải khác", async () => {
  const { store, log } = fake([league(1, "x"), league(2, "y", { refreshed_at: null, api_query: "league=Y" }), league(3, "hong", { refreshed_at: null, api: "bad" })]), asked: string[] = [];
  const api: SportsApi = { calls: () => asked.length, table: async () => null, games: async (a, _q, y, date) => { asked.push(`${a} ${y} ${date ?? "cả mùa"}`); if (a === "bad") throw new Error("525"); return [sg(-2, true), sg(48, false)]; } };
  const r = await ingestSports({ store, api, models: {}, now: () => NOW, log: () => {} });
  assert.deepEqual(asked, ["basketball 2026 2026-12-28", "basketball 2026 cả mùa", "bad 2026 cả mùa"]);
  assert.deepEqual(r.failures, ["hong: 525"]);
  assert.deepEqual(log.filter((x) => x.startsWith("retire")), ["retire 2 2026 2"]); // chỉ sau khi nạp cả mùa
  assert.ok(log.includes("update 2 standings") && log.includes("update 2 refreshed_at") && !log.includes("update 3 refreshed_at"));
});

test("hết mùa thì chuyển sang mùa sau khi lịch đã gần", async () => {
  const { store, log } = fake([league(2, "y", { refreshed_at: null })]);
  const api: SportsApi = { calls: () => 0, table: async () => null, games: async (_a, _q, y) => (y === 2026 ? [sg(-900, true)] : [sg(200, false)]) };
  await ingestSports({ store, api, models: {}, now: () => NOW, log: () => {} });
  assert.ok(log.includes("save y 2026 1") && log.includes("update 2 season") && log.includes("save y 2027 1"));
});

test("NBA: bỏ giao hữu trước mùa, giữ cả mùa khi không có quãng nghỉ trong tháng 10", () => {
  const s = (d: string): SportGame => ({ ...sg(0, true), at: `${d}T23:00:00.000Z` });
  assert.deepEqual(withoutPreseason([s("2026-10-04"), s("2026-10-16"), s("2026-10-20"), s("2026-10-21"), s("2027-02-13"), s("2027-02-19")]).map((g) => g.at.slice(0, 10)), ["2026-10-20", "2026-10-21", "2027-02-13", "2027-02-19"]);
  assert.equal(withoutPreseason([s("2026-10-20"), s("2026-10-21")]).length, 2);
});

test("Radar AI đổi bản: nạp lại cả mùa này và ba mùa cũ, dọn trận không còn dùng; bản không đổi thì thôi", async () => {
  const full = { history: [2025, 2024, 2023] }, model = { ...MODEL, version: 2 };
  const { store, log } = fake([league(2, "y", { ...full, radar_version: model.version - 1 }), league(3, "z", { ...full, radar_version: model.version })]), asked: number[] = [];
  const api: SportsApi = { calls: () => 0, table: async () => null, games: async (_a, _q, y) => { asked.push(y); return [sg(-2, true), sg(48, false)]; } };
  await ingestSports({ store, api, models: { y: model, z: model }, now: () => NOW, log: () => {} });
  assert.deepEqual(asked, [2026, 2025, 2024, 2023]);
  assert.deepEqual(log.filter((x) => x.startsWith("retire")), ["retire 2 2026 2", "retire 2 2025 1", "retire 2 2024 1", "retire 2 2023 1"]);
});

test("đội mang mã khác ở bảng: chỉ nhận khi thành tích khớp hẳn một đội", () => {
  const g = (id: number, h: number, a: number, x: number, y: number): DbGame => ({ id, season: 2026, provider_key: String(id), home_team_id: h, away_team_id: a, starts_at: "2026-10-01T00:00:00Z", status: "finished", home_score: x, away_score: y });
  const games = [g(1, 1, 2, 30, 20), g(2, 2, 3, 25, 25), g(3, 3, 1, 28, 29)], row = (p: number, w: number, l: number, f: number, a: number) => ({ key: "z", pos: 1, p, w, d: 0, l, f, a, pts: null });
  assert.equal(sameRecord(row(2, 2, 0, 59, 48), games), 1);
  assert.equal(sameRecord(row(2, 2, 0, 59, 47), games), null);
  const table = (key: string) => [{ name: "", rows: [{ ...row(2, 2, 0, 59, 48), key }] }];
  assert.equal(rowTeams(table("cũ"), new Map([["cũ", 9]]), games).get("cũ"), 1); // mã của mùa trước, đội 9 chưa đá trận nào
  assert.equal(rowTeams(table("b"), new Map([["b", 2]]), games).get("b"), 2); // đội đang đá thì giữ nguyên
  assert.equal(rowTeams([...table("cũ"), { name: "", rows: [{ ...row(0, 0, 0, 0, 0), key: "a" }] }], new Map([["cũ", 9], ["a", 1]]), games).get("cũ"), 9); // đội khớp đã có dòng
  assert.equal(sameRecord(row(1, 1, 0, 3, 1), [g(1, 1, 2, 3, 1), g(2, 3, 4, 3, 1)]), null); // hai đội giống hệt nhau
});
