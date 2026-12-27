import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchOfficial, OFFICIAL_SOURCES, type OfficialSource } from "./finance.ts";

// Con số giả; chỉ hình dạng giống phản hồi thật.
const read = (source: OfficialSource, key: string, body: string, status = 200) =>
  fetchOfficial(source, key, { acquire: async () => {}, fetch: (async () => new Response(body, { status })) as unknown as typeof fetch });

test("đọc bốn nguồn chính thức về cùng một dạng, xếp theo thời gian", async () => {
  const ecb = await read("ecb", "K", "KEY,FREQ,TIME_PERIOD,OBS_VALUE\nK,D,2027-01-05,1.5\nK,D,2027-01-04,1.25\nK,D,2027-01-06,\n");
  assert.deepEqual(ecb.data, [{ provider_key: "K", period: "2027-01-04", value: 1.25 }, { provider_key: "K", period: "2027-01-05", value: 1.5 }]);
  const fed = await read("nyfed", "effr", JSON.stringify({ refRates: [{ effectiveDate: "2027-01-04", percentRate: 9.5 }] }));
  assert.deepEqual(fed.data, [{ provider_key: "effr", period: "2027-01-04", value: 9.5 }]);
  const target = await read("nyfed", "effr-target", JSON.stringify({ refRates: [{ effectiveDate: "2027-01-04", percentRate: 9.5, targetRateFrom: 9.25, targetRateTo: 9.75 }] }));
  assert.deepEqual(target.data, [{ provider_key: "effr-target", period: "2027-01-04", value: 9.75 }]);
  assert.match(target.url, /unsecured\/effr\/last/);
  await assert.rejects(read("nyfed", "effr-target", JSON.stringify({ refRates: [{ effectiveDate: "2027-01-04", percentRate: 9.5, targetRateTo: "" }] })), /thiếu số/);
  const bls = await read("bls", "S", JSON.stringify({ status: "REQUEST_SUCCEEDED", Results: { series: [{ data: [{ year: "2027", period: "M02", value: "11.0" }, { year: "2027", period: "M01", value: "-" }, { year: "2026", period: "M13", value: "9" }] }] } }));
  assert.deepEqual(bls.data, [{ provider_key: "S", period: "2027-02-01", value: 11 }]);
  const wb = await read("worldbank", "VN/X", JSON.stringify([{}, [{ date: "2026", value: null }, { date: "2025", value: 7 }]]));
  assert.deepEqual(wb.data, [{ provider_key: "VN/X", period: "2025-01-01", value: 7 }]);
  assert.match(wb.url, /country\/VN\/indicator\/X/);
});

test("nguồn lỗi hoặc đổi dạng thì báo, không trả dữ liệu rỗng", async () => {
  await assert.rejects(read("ecb", "K", "", 503));
  await assert.rejects(read("ecb", "K", "A,B\n1,2"));
  await assert.rejects(read("bls", "S", JSON.stringify({ status: "REQUEST_NOT_PROCESSED", message: [] })));
  await assert.rejects(read("nyfed", "effr", "{}"));
});

test("BLS: có khoá đăng ký thì dùng bản có hạn mức riêng", () => {
  assert.equal(OFFICIAL_SOURCES.bls.url("S", {}), "https://api.bls.gov/publicAPI/v1/timeseries/data/S");
  assert.equal(OFFICIAL_SOURCES.bls.url("S", { blsKey: "a b" }), "https://api.bls.gov/publicAPI/v2/timeseries/data/S?registrationkey=a%20b");
});

test("Kho bạc Mỹ: đọc đúng cột, bỏ ô trống, cắt phần cũ trước khi lưu", async () => {
  // Số giả.
  const csv = 'Date,"6 Mo","2 Yr"\n01/04/2027,1.50,\n12/31/2026,1.25,2.00\n11/02/2026,1.00,1.75';
  const send = (since?: string) => fetchOfficial("ustreasury", "6 Mo", { acquire: async () => {}, ...(since && { since }), fetch: async () => new Response(csv) });
  assert.deepEqual((await send("2026-12-01")).data.map((d) => [d.period, d.value]), [["2026-12-31", 1.25], ["2027-01-04", 1.5]]);
  assert.ok(!(await send("2026-12-01")).raw.includes("11/02/2026"));
  assert.equal((await send()).data.length, 3);
  assert.deepEqual(OFFICIAL_SOURCES.ustreasury.parse(csv, "2 Yr").map((d) => d.period), ["2026-12-31", "2026-11-02"]);
  assert.throws(() => OFFICIAL_SOURCES.ustreasury.parse(csv, "5 Yr"), /thiếu cột/);
});
test("ECB: khoá kèm bộ dữ liệu thì không thêm EXR", () => {
  assert.match(OFFICIAL_SOURCES.ecb.url("FM/D.X", {}), /data\/FM\/D\.X\?/);
  assert.match(OFFICIAL_SOURCES.ecb.url("D.USD.EUR.SP00.A", {}), /data\/EXR\/D\.USD/);
});

test("BLS: chỉ xin theo năm khi cần lịch sử xa, tối đa hai mươi năm", () => {
  const url = OFFICIAL_SOURCES.bls.url;
  assert.match(url("CUUR0000SA0", { blsKey: "k", since: "2005-01-01" }), /startyear=2005&endyear=2024$/);
  assert.doesNotMatch(url("CUUR0000SA0", { blsKey: "k", since: new Date().toISOString().slice(0, 10) }), /startyear/);
  assert.doesNotMatch(url("CUUR0000SA0", { since: "2005-01-01" }), /startyear/);
});
