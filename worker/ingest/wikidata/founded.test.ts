import assert from "node:assert/strict";
import { test } from "node:test";
import { foundedQuery, parseFounded, pickYear, teamFounded } from "./founded.ts";

const u = (id: string) => ({ value: `http://www.wikidata.org/entity/${id}` });
const row = (club: string, date: string, prec: number) => ({ club: u(club), date: { value: date }, prec: { value: String(prec) } });

test("đọc năm thành lập: bỏ mốc chỉ chính xác tới thập kỷ và năm vô lý", () => {
  const rows = parseFounded({ results: { bindings: [row("Q1", "1886-01-01T00:00:00Z", 9), row("Q1", "1880-01-01T00:00:00Z", 8), row("Q2", "1905-03-10T00:00:00Z", 11), row("Q3", "0900-01-01T00:00:00Z", 9)] } });
  assert.deepEqual(rows, [{ club: "Q1", year: 1886, precision: 9 }, { club: "Q2", year: 1905, precision: 11 }]);
  assert.throws(() => parseFounded({}), /không đúng dạng/);
});

test("đội lập lại nhiều lần: lấy năm sớm nhất; không có mốc thì để trống", () => {
  assert.equal(pickYear([{ club: "Q1", year: 2002, precision: 9 }, { club: "Q1", year: 1926, precision: 9 }]), 1926);
  assert.equal(pickYear([]), null);
  const { founded, missing } = teamFounded([{ club: "Q1", year: 1886, precision: 9 }], { a: "Q1", b: "Q2" });
  assert.deepEqual(founded, [{ team_slug: "a", team_key: "Q1", year: 1886 }]);
  assert.deepEqual(missing, ["b"]);
  assert.match(foundedQuery(["Q1", "Q2"]), /wd:Q1 wd:Q2/);
});
