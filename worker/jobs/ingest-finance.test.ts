import assert from "node:assert/strict";
import { test } from "node:test";
import { ingestFinance, type FinanceIndicator, type FinanceStore } from "./ingest-finance.ts";

// Con số giả. Kho giả bắt chước ingest_observations(): chỉ đếm dòng mới hoặc đã đổi.
const NOW = Date.parse("2027-01-10T16:00:00Z");
const fed: FinanceIndicator = { id: 1, source_key: "nyfed", provider_key: "effr", frequency: "daily" };
const ecb: FinanceIndicator = { id: 2, source_key: "ecb", provider_key: "K", frequency: "daily" };
const fedBody = (day = "2027-01-08", v = 9) => JSON.stringify({ refRates: [{ effectiveDate: day, percentRate: v }] });

function setup(indicators: FinanceIndicator[], answer: (url: string, call: number) => Response) {
  const rows = new Map<string, number>();
  const jobs: { records: number; error: string | null }[] = [];
  const urls: string[] = [];
  const waits: number[] = [];
  let raws = 0;
  const store: FinanceStore = {
    indicators: async () => indicators,
    lastPeriod: async (id) => [...rows.keys()].filter((k) => k.startsWith(`${id}|`)).map((k) => k.split("|")[1]!).sort().at(-1) ?? null,
    firstPeriod: async (id) => [...rows.keys()].filter((k) => k.startsWith(`${id}|`)).map((k) => k.split("|")[1]!).sort()[0] ?? null,
    startJob: async () => jobs.push({ records: -1, error: "đang chạy" }) - 1,
    finishJob: async (id, r) => void (jobs[id] = r),
    saveRaw: async () => void raws++,
    ingest: async (source, _key, data) => {
      const id = indicators.find((i) => i.source_key === source)!.id;
      const changed = data.filter((d) => rows.get(`${id}|${d.period}`) !== d.value);
      changed.forEach((d) => rows.set(`${id}|${d.period}`, d.value));
      return changed.length;
    },
  };
  const run = () =>
    ingestFinance({
      store, acquire: async () => {}, blsKey: "khoa-bi-mat", now: () => NOW, log: () => {}, sleep: async (ms) => void waits.push(ms),
      fetch: (async (u: string) => (urls.push(u), answer(u, urls.length))) as unknown as typeof fetch,
    });
  return { run, jobs, urls, waits, raws: () => raws };
}

test("chạy lại không ghi thêm; lần sau chỉ xin từ 30 ngày trước số cuối", async () => {
  const s = setup([ecb], () => new Response("TIME_PERIOD,OBS_VALUE\n2027-01-07,1.5\n2027-01-08,1.6\n"));
  assert.deepEqual(await s.run(), { saved: 2, failures: [], warnings: [] });
  assert.deepEqual(await s.run(), { saved: 0, failures: [], warnings: [] });
  assert.match(s.urls[0]!, /startPeriod=2025-01-10/);
  assert.match(s.urls[1]!, /startPeriod=2026-12-09/);
  assert.equal(s.raws(), 1, "không có gì mới thì không lưu phản hồi thô");
});

test("chuỗi cần cả lịch sử: xin từ đầu tới khi đủ, rồi trở về nhịp 30 ngày", async () => {
  const eur: FinanceIndicator = { ...ecb, provider_key: "D.USD.EUR.SP00.A" };
  const recent = "2027-01-07,1.5\n2027-01-08,1.6\n";
  const s = setup([eur], (_, call) => new Response(`TIME_PERIOD,OBS_VALUE\n${call === 1 ? "" : "1999-01-04,1.2\n"}${recent}`));
  await s.run();
  assert.equal((await s.run()).saved, 1, "lần sau mới có kỳ đầu thì chỉ thêm kỳ đó");
  await s.run();
  assert.deepEqual(s.urls.map((u) => /startPeriod=(.*)/.exec(u)![1]), ["1999-01-04", "1999-01-04", "2026-12-09"]);
});

test("lỗi tạm thời thì thử lại có giãn cách rồi thành công", async () => {
  const s = setup([fed], (_, call) => (call < 3 ? new Response("", { status: 504 }) : new Response(fedBody())));
  assert.deepEqual(await s.run(), { saved: 1, failures: [], warnings: [] });
  assert.deepEqual(s.waits, [30_000, 120_000]);
});

test("bị từ chối thì dừng ngay, không gọi dồn; nguồn khác vẫn chạy", async () => {
  for (const status of [403, 429]) {
    const s = setup([ecb, fed], (u) => (u.includes("ecb") ? new Response("", { status }) : new Response(fedBody())));
    const { saved, failures } = await s.run();
    assert.equal(saved, 1);
    assert.equal(failures.length, 1);
    assert.equal(s.urls.length, 2);
    assert.match(s.jobs[0]!.error!, new RegExp(String(status)));
    assert.deepEqual(s.jobs[1], { records: 1, error: null });
  }
});

test("hết lượt thử, nguồn đổi dạng, hoặc ngừng cập nhật thì báo lỗi", async () => {
  assert.equal((await setup([fed], () => new Response("", { status: 503 })).run()).failures.length, 1);
  assert.equal((await setup([fed], () => new Response("{}")).run()).failures.length, 1);
  assert.equal((await setup([fed], () => new Response('{"refRates":[]}')).run()).failures.length, 1);
  const stale = await setup([fed], () => new Response(fedBody("2026-12-20"))).run();
  assert.equal(stale.saved, 1);
  assert.match(stale.failures[0]!, /21 ngày/);
});

test("lấy hụt khi số đang có còn mới thì chỉ cảnh báo; số cũ rồi thì báo lỗi", async () => {
  for (const [day, expected] of [["2027-01-08", "warnings"], ["2027-01-02", "failures"]] as const) {
    const s = setup([fed], (_, call) => (call === 1 ? new Response(fedBody(day)) : new Response("", { status: 403 })));
    await s.run();
    const second = await s.run();
    assert.equal(second[expected].length, 1, day);
    assert.equal(second.failures.length + second.warnings.length, 1);
    assert.match(s.jobs[1]!.error!, /403/);
  }
});

test("khoá BLS không lọt vào câu báo lỗi", async () => {
  const bls: FinanceIndicator = { id: 3, source_key: "bls", provider_key: "S", frequency: "monthly" };
  const s = setup([bls], () => new Response('{"status":"REQUEST_NOT_PROCESSED","message":["The key:khoa-bi-mat is invalid."]}'));
  const { failures } = await s.run();
  assert.match(failures[0]!, /\*\*\*/);
  assert.ok(!(failures[0]! + s.jobs[0]!.error!).includes("khoa-bi-mat"));
});

test("BLS: lấy bù lịch sử xa không bị coi là số cũ, rồi trở về nhịp thường", async () => {
  const cpi: FinanceIndicator = { id: 3, source_key: "bls", provider_key: "CUUR0000SA0", frequency: "monthly" };
  // Số giả.
  const body = (rows: [string, string][]) => new Response(JSON.stringify({ status: "REQUEST_SUCCEEDED", Results: { series: [{ data: rows.map(([year, period]) => ({ year, period, value: "5" })) }] } }));
  const s = setup([cpi], (_, call) => (call === 2 ? body([["2024", "M12"], ["2005", "M01"]]) : body([["2026", "M12"], ["2025", "M01"]])));
  assert.equal((await s.run()).saved, 2);
  assert.deepEqual(await s.run(), { saved: 2, failures: [], warnings: [] });
  await s.run();
  assert.deepEqual(s.urls.map((u) => u.includes("startyear=2005&endyear=2024")), [true, true, false]);
});
