import assert from "node:assert/strict";
import { test } from "node:test";
import { LEAGUE_ALIASES, shownAliases, TEAM_ALIASES, teamAliases } from "./aliases.ts";
import { LEAGUES } from "./leagues.ts";

test("mỗi tên ghi một lần trong cùng một đội, không có khoảng trắng thừa", () => {
  for (const [slug, n] of [...Object.entries(TEAM_ALIASES), ...Object.entries(LEAGUE_ALIASES)]) {
    const names = [...(n.any ?? []), ...(n.vi ?? []), ...(n.en ?? [])];
    assert.ok(names.length > 0, slug);
    assert.equal(new Set(names.map((x) => x.toLowerCase())).size, names.length, slug);
    for (const x of names) assert.equal(x, x.normalize("NFC").trim(), `${slug}: ${x}`);
  }
});

test("mọi giải đang có trên trang đều có tên gọi khác, không có giải lạ", () => {
  assert.deepEqual(Object.keys(LEAGUE_ALIASES).sort(), [...LEAGUES.map((l) => l.key), "champions-league"].sort());
});

test("trang đội chỉ hiện tên đúng ngôn ngữ và bỏ tên đã nằm trong tên chính", () => {
  assert.deepEqual(shownAliases("manchester-united", "vi", "Manchester United"), ["Man Utd", "MU", "Quỷ đỏ"]);
  assert.ok(!shownAliases("manchester-united", "en", "Manchester United").includes("Quỷ đỏ"));
  assert.deepEqual(shownAliases("leeds-united", "vi", "Leeds United"), []);
  assert.deepEqual(shownAliases("club-atletico-de-madrid", "en", "Club Atlético de Madrid"), ["Atletico Madrid"]);
  assert.deepEqual(shownAliases("doi-la", "vi", "Đội lạ"), []);
  assert.ok(teamAliases("arsenal").includes("The Gunners") && teamAliases("arsenal").includes("Pháo thủ"));
});
