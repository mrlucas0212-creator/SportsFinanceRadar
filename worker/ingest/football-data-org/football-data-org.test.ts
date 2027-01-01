import assert from "node:assert/strict";
import { test } from "node:test";
import { ProviderBlocked } from "../api-football/client.ts";
import { createFootballDataOrg, MAX_RATE_WAITS } from "./client.ts";
import { mapMatch, mapSquad, teamsKnown, type FdoMatch } from "./map.ts";

// Con số và tên giả; chỉ hình dạng giống phản hồi thật.
const match = (over: Partial<FdoMatch> = {}): FdoMatch => ({
  id: 7, utcDate: "2026-08-21T19:00:00Z", status: "FINISHED", matchday: 1,
  competition: { id: 2021, name: "Giải thử" }, season: { startDate: "2026-08-21" },
  homeTeam: { id: 1, name: "Đội A" }, awayTeam: { id: 2, name: "Đội B" },
  score: { duration: "REGULAR", fullTime: { home: 3, away: 0 } },
  ...over,
});

test("chuẩn hoá trận: mùa theo năm bắt đầu, tỉ số 90 phút", () => {
  const m = mapMatch(match());
  assert.deepEqual([m.provider_key, m.season_key, m.round, m.status, m.kickoff_at], ["7", "2026", "1", "finished", "2026-08-21T19:00:00.000Z"]);
  assert.deepEqual([m.score, m.score_90], [{ home: 3, away: 0 }, { home: 3, away: 0 }]);
  assert.equal(mapMatch(match({ status: "SCHEDULED", utcDate: "2027-03-20T00:00:00Z", score: { duration: "REGULAR", fullTime: { home: null, away: null } } })).kickoff_confirmed, false, "mới có ngày dự kiến");
  const later = mapMatch(match({ status: "TIMED", score: { duration: "REGULAR", fullTime: { home: null, away: null } } }));
  assert.equal(later.kickoff_confirmed, true, "TIMED là đã chốt giờ");
  assert.deepEqual([later.status, later.score, later.score_90], ["scheduled", null, null]);
});

test("Championship để nhãn SCHEDULED cả mùa: giờ cụ thể trong hai tuần tới là giờ thật, 00:00 UTC vẫn là giờ tạm", () => {
  const now = Date.parse("2027-01-01T04:00:00Z"), none = { duration: "REGULAR", fullTime: { home: null, away: null } };
  const known = (utcDate: string) => mapMatch(match({ status: "SCHEDULED", utcDate, score: none }), now).kickoff_confirmed;
  assert.equal(known("2027-01-01T12:30:00Z"), true, "đá hôm nay");
  assert.equal(known("2027-01-14T15:00:00Z"), true);
  assert.equal(known("2027-01-16T15:00:00Z"), false, "còn hơn hai tuần: có thể dời theo lịch truyền hình");
  assert.equal(known("2027-01-02T00:00:00Z"), false, "giờ tạm");
});

test("đường nạp thật dùng giờ hiện tại để xét giờ bóng lăn, không dùng nhầm số thứ tự trong danh sách", async () => {
  const at = new Date(Math.floor(Date.now() / 86_400_000 + 1) * 86_400_000 + 15 * 3_600_000).toISOString(), x = match({ status: "SCHEDULED", utcDate: at, score: { duration: "REGULAR", fullTime: { home: null, away: null } } });
  const provider = createFootballDataOrg({ api_key: "khoa-thu", acquire: async () => {}, fetch: (async () => new Response(JSON.stringify({ matches: [x, x] }))) as unknown as typeof fetch });
  assert.deepEqual((await provider.matchesBySeason("ELC", "2026")).data.map((m) => m.kickoff_confirmed), [true, true]);
  assert.deepEqual((await provider.matchesBetween(["ELC"], "2027-01-01", "2027-01-02")).data.map((m) => m.kickoff_confirmed), [true, true]);
});

test("trận luân lưu: tỉ số cuối tính hiệp phụ, không tính luân lưu", () => {
  const m = mapMatch(match({ score: { duration: "PENALTY_SHOOTOUT", fullTime: { home: 6, away: 5 }, regularTime: { home: 1, away: 1 }, extraTime: { home: 1, away: 1 } } }));
  assert.deepEqual([m.score, m.score_90], [{ home: 2, away: 2 }, { home: 1, away: 1 }]);
});

test("cúp: vòng đấu loại ghi tên giai đoạn; vòng phân hạng giữ số vòng; trận chưa biết đội thì chưa nạp", () => {
  assert.equal(mapMatch(match({ stage: "LEAGUE_STAGE", matchday: 6 })).round, "6");
  assert.equal(mapMatch(match({ stage: "LAST_16", matchday: 1 })).round, "last-16");
  assert.equal(mapMatch(match({ stage: "REGULAR_SEASON", matchday: 18 })).round, "18");
  assert.equal(teamsKnown(match({})), true);
  assert.equal(teamsKnown(match({ homeTeam: { id: null, name: null } })), false);
});

test("dữ liệu lạ thì báo lỗi, không đoán", () => {
  assert.throws(() => mapMatch(match({ status: "MOI_LA" })), /Trạng thái lạ/);
  assert.throws(() => mapMatch(match({ score: { duration: "REGULAR", fullTime: { home: null, away: null } } })), /Thiếu tỉ số/);
  assert.throws(() => mapMatch(match({ score: { duration: "EXTRA_TIME", fullTime: { home: 2, away: 1 } } })), /Thiếu tỉ số/);
});

test("đội hình: vị trí chuẩn hoá, ngày sinh sai dạng thì để trống", () => {
  const squad = mapSquad({ id: 1, name: "Đội A FC", shortName: "A", squad: [
    { id: 10, name: "Người Một", position: "Offence", dateOfBirth: "1999-02-03", nationality: "X" },
    { id: 11, name: "Người Hai", position: "Libero", dateOfBirth: "1999", nationality: null },
    { id: 12, name: "Người Ba", position: null, dateOfBirth: null, nationality: null },
  ] });
  assert.deepEqual(squad.team, { key: "1", name: "Đội A", short_name: "A", code: null, crest: null });
  // Mã ba chữ: đúng dạng thì giữ, sai dạng thì để trống.
  assert.equal(mapSquad({ id: 1, name: "Đội A FC", tla: "DOA", squad: [] }).team.code, "DOA");
  assert.equal(mapSquad({ id: 1, name: "Đội A FC", tla: "doa-1", squad: [] }).team.code, null);
  // Huy hiệu: chỉ nhận ảnh trên máy chủ huy hiệu của nguồn.
  assert.equal(mapSquad({ id: 1, name: "Đội A FC", crest: "https://crests.football-data.org/1.png", squad: [] }).team.crest, "https://crests.football-data.org/1.png");
  assert.equal(mapSquad({ id: 1, name: "Đội A FC", crest: "https://example.com/1.png", squad: [] }).team.crest, null);
  assert.equal(mapSquad({ id: 2, name: "AFC Thử", squad: [] }).team.name, "Thử");
  assert.deepEqual(squad.players.map((p) => [p.key, p.position, p.born]), [["10", "forward", "1999-02-03"], ["11", null, null], ["12", null, null]]);
});

test("gọi đúng địa chỉ, qua cửa giới hạn; bị từ chối thì không gọi thêm", async () => {
  const calls: string[] = [];
  let waits = 0;
  const make = (status: number, body: unknown) =>
    createFootballDataOrg({
      api_key: "khoa-thu",
      acquire: async () => void waits++,
      fetch: (async (url: string, init: RequestInit) => {
        calls.push(`${url} ${(init.headers as Record<string, string>)["X-Auth-Token"]}`);
        return new Response(JSON.stringify(body), { status });
      }) as unknown as typeof fetch,
    });
  const ok = await make(200, { matches: [match()] }).matchesBySeason("PL", "2026");
  assert.equal(calls[0], "https://api.football-data.org/v4/competitions/PL/matches?season=2026 khoa-thu");
  assert.equal(ok.data.length, 1);
  assert.equal(waits, 1);
  await assert.rejects(make(200, { teams: "sai" }).squads("PL", "2026"), /không đúng dạng/);

  const refused = make(429, {});
  await assert.rejects(refused.squads("PL", "2026"), ProviderBlocked);
  const before = calls.length;
  await assert.rejects(refused.matchesBySeason("PL", "2026"), ProviderBlocked);
  assert.equal(calls.length, before);
});

test("quá hạn mức phút: chờ rồi gọi lại, có giới hạn số lần chờ", async () => {
  const slept: number[] = [];
  let answers: number[] = [];
  let asked = 0;
  const provider = createFootballDataOrg({
    api_key: "khoa-thu", acquire: async () => {}, sleep: async (ms) => { slept.push(ms); },
    fetch: (async () => {
      asked += 1;
      const status = answers.shift() ?? 200;
      return new Response(JSON.stringify({ matches: [] }), { status, headers: status === 429 ? { "retry-after": "20" } : {} });
    }) as unknown as typeof fetch,
  });
  answers = [429, 200];
  assert.equal((await provider.matchesBySeason("PD", "2025")).data.length, 0);
  assert.deepEqual(slept, [21_000]);
  assert.equal(asked, 2);
  // Chờ rồi vẫn bị từ chối: dừng hẳn nguồn này trong lượt chạy, không gọi thêm.
  answers = [429, 429];
  await assert.rejects(provider.matchesBySeason("SA", "2025"), ProviderBlocked);
  await assert.rejects(provider.matchesBySeason("BL1", "2025"), ProviderBlocked);
  assert.equal(asked, 4);
  assert.ok(MAX_RATE_WAITS <= 3, "ba lần chờ là tối đa ba phút, vẫn trong hạn 30 phút của lượt nạp");
});

test("nguồn lỗi máy chủ: hỏi lại đúng một lần, có qua cửa giới hạn; Worker tỉ số thì không", async () => {
  let answers: number[] = [], asked = 0, waits = 0;
  const make = (rate_waits?: number) => createFootballDataOrg({
    api_key: "khoa-thu", acquire: async () => void waits++, sleep: async () => {}, ...(rate_waits !== undefined && { rate_waits }),
    fetch: (async () => { asked++; return new Response(JSON.stringify({ matches: [] }), { status: answers.shift() ?? 200 }); }) as unknown as typeof fetch,
  });
  answers = [500];
  assert.equal((await make().matchesBySeason("CL", "2026")).data.length, 0);
  assert.deepEqual([asked, waits], [2, 2]);
  answers = [500, 503];
  await assert.rejects(make().matchesBySeason("CL", "2026"), /503/);
  assert.equal(asked, 4);
  answers = [500];
  await assert.rejects(make(0).matchesBySeason("CL", "2026"), /500/);
  assert.equal(asked, 5);
});

test("tỉ số hiệp một đi kèm tỉ số 90 phút khi nguồn có; không có thì không thêm gì", () => {
  const withHalf = mapMatch(match({ score: { duration: "REGULAR", fullTime: { home: 3, away: 0 }, halfTime: { home: 1, away: 0 } } }));
  assert.deepEqual(withHalf.score_90, { home: 3, away: 0, half: { home: 1, away: 0 } });
  assert.deepEqual(mapMatch(match({ score: { duration: "REGULAR", fullTime: { home: 3, away: 0 }, halfTime: { home: null, away: null } } })).score_90, { home: 3, away: 0 });
  assert.equal(mapMatch(match({ status: "IN_PLAY", score: { duration: "REGULAR", fullTime: { home: 1, away: 0 }, halfTime: { home: 1, away: 0 } } })).score_90, null, "trận chưa xong không có tỉ số 90 phút");
});
