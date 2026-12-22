import assert from "node:assert/strict";
import { test } from "node:test";
import { createApiFootball, ProviderBlocked } from "./api-football/client.ts";
import { mapEvents, mapLineups, mapMatch, type ApiFixture } from "./api-football/map.ts";
import { rememberSeasons } from "./football-data-org/client.ts";
import { createRateLimiter, QuotaExceeded, type Clock } from "./rate-limiter.ts";

// Trận, đội và cầu thủ dưới đây là bịa; chỉ hình dạng dữ liệu giống API thật.
const fixture = (over: Partial<ApiFixture> = {}): ApiFixture => ({
  fixture: { id: 1, date: "2027-03-20T19:15:00+07:00", venue: { id: null, name: "Sân Mẫu" }, status: { short: "FT", elapsed: 90 } },
  league: { id: 9, name: "Giải Mẫu", season: 2027, round: "Regular Season - 1" },
  teams: { home: { id: 10, name: "Đội A" }, away: { id: 20, name: "Đội B" } },
  goals: { home: 3, away: 2 },
  score: { fulltime: { home: 2, away: 2 } },
  ...over,
});
const withStatus = (short: string, over: Partial<ApiFixture> = {}) =>
  fixture({ fixture: { ...fixture().fixture, status: { short, elapsed: 61 } }, ...over });

function fakeClock(start = Date.UTC(2027, 0, 1)): Clock & { t: number } {
  const clock = { t: start, now: () => clock.t, sleep: async (ms: number) => void (clock.t += ms) };
  return clock;
}

test("gọi song song vẫn không vượt hạn mức phút", async () => {
  const clock = fakeClock();
  const acquire = createRateLimiter({ per_minute: 6, per_day: 90 }, 0, clock);
  const times: number[] = [];
  await Promise.all(Array.from({ length: 30 }, () => acquire().then(() => times.push(clock.t))));
  assert.equal(times.length, 30);
  for (const t of times) assert.ok(times.filter((x) => x >= t && x < t + 60_000).length <= 6);
});

test("hết hạn mức ngày thì dừng, sang ngày UTC mới thì mở lại", async () => {
  const clock = fakeClock();
  const acquire = createRateLimiter({ per_minute: 60, per_day: 3 }, 2, clock);
  await acquire();
  await assert.rejects(acquire(), QuotaExceeded);
  clock.t += 86_400_000;
  await acquire();
});

const provider = (bodies: unknown[], status = 200) => {
  const seen: string[] = [];
  const api = createApiFootball({
    api_key: "khoa-gia",
    acquire: async () => {},
    fetch: (async (url: string) => {
      seen.push(url);
      return new Response(JSON.stringify(bodies[Math.min(seen.length, bodies.length) - 1]), { status });
    }) as unknown as typeof fetch,
  });
  return { api, seen };
};

test("bị nhà cung cấp chặn thì không gọi thêm lần nào", async () => {
  const { api, seen } = provider([{ errors: { access: "Your account is suspended" }, response: [] }]);
  const results = await Promise.allSettled([api.matchesByDate("2027-03-20"), api.matchesByDate("2027-03-21"), api.matchDetail("1")]);
  assert.ok(results.every((r) => r.status === "rejected"));
  const before = seen.length;
  await assert.rejects(api.matchDetail("1"), ProviderBlocked);
  assert.equal(seen.length, before);
  await assert.rejects(provider([{}], 429).api.matchDetail("1"), ProviderBlocked);
});

test("lỗi do gói không đủ quyền là lỗi thường, không khoá các lời gọi khác", async () => {
  const { api } = provider([{ errors: { plan: "no access to this season" }, response: [] }, { errors: [], response: [fixture()] }]);
  await assert.rejects(api.matchesBySeason("9", "2027"), (e) => !(e instanceof ProviderBlocked));
  const got = await api.matchesBySeason("9", "2024");
  assert.equal(got.data[0]!.provider_key, "1");
  assert.ok(got.raw);
});

test("chuẩn hoá trận: giờ UTC, tách tỉ số 90 phút khỏi tỉ số cuối", () => {
  const m = mapMatch(withStatus("AET"));
  assert.equal(m.kickoff_at, "2027-03-20T12:15:00.000Z");
  assert.deepEqual([m.status, m.score, m.score_90, m.venue], ["finished", { home: 3, away: 2 }, { home: 2, away: 2 }, null]);
  const live = mapMatch(withStatus("2H", { goals: { home: 1, away: 0 } }));
  assert.deepEqual([live.status, live.minute, live.score_90], ["live", 61, null]);
  const none = { home: null, away: null };
  assert.equal(mapMatch(withStatus("NS", { goals: none })).score, null);
  assert.throws(() => mapMatch(withStatus("XYZ")));
  assert.throws(() => mapMatch(withStatus("FT", { goals: none })));
});

test("chuẩn hoá sự kiện và đội hình", () => {
  const event = (type: string, detail: string, player = { id: null as number | null, name: "Người Mẫu" as string | null }) =>
    ({ time: { elapsed: 90, extra: 3 }, team: { id: 10 }, player, type, detail });
  const x = fixture({
    events: [event("Goal", "Normal Goal"), event("Goal", "Missed Penalty"), event("Goal", "Own Goal"), event("Card", "Red Card"), event("Var", "Goal cancelled"), event("subst", "Substitution 1", { id: 5, name: null })],
    lineups: [{ team: { id: 10 }, formation: null, coach: { id: 7, name: "HLV Mẫu" }, startXI: [{ player: { id: 1, name: "Một", number: 9 } }], substitutes: [{ player: { id: null, name: "Hai", number: null } }] }],
  });
  assert.deepEqual(mapEvents(x).map((e) => e.type), ["goal", "own_goal", "red", "sub"]);
  assert.deepEqual(mapEvents(x)[0], { minute: 90, extra_minute: 3, type: "goal", team_key: "10", player: { key: null, name: "Người Mẫu" } });
  assert.deepEqual(mapLineups(x)[0]!.players.map((p) => [p.key, p.is_starter]), [["1", true], [null, false]]);
});

test("mỗi (giải, mùa) chỉ hỏi nguồn một lần trong một lượt chạy; lời gọi hỏng thì hỏi lại", async () => {
  let calls = 0;
  let broken = true;
  const provider = rememberSeasons({
    name: "x",
    async matchesBySeason(competition: string, season: string) {
      calls += 1;
      if (competition === "SA" && broken) throw new Error("hỏng");
      return `${competition}:${season}`;
    },
  });
  assert.deepEqual(await Promise.all([provider.matchesBySeason("PL", "2023"), provider.matchesBySeason("PL", "2023"), provider.matchesBySeason("PL", "2024")]), ["PL:2023", "PL:2023", "PL:2024"]);
  assert.equal(calls, 2);
  await assert.rejects(provider.matchesBySeason("SA", "2023"));
  broken = false;
  assert.equal(await provider.matchesBySeason("SA", "2023"), "SA:2023");
  assert.equal(calls, 4);
  assert.equal(provider.name, "x");
});
