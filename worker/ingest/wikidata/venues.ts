import { STALE_ON_WIKIDATA, TEAM_QIDS } from "./teams.ts";

/** Một dòng kết quả SPARQL: một câu lạc bộ, một phát biểu "sân nhà" (P115), một phát biểu sức chứa (P1083) của sân đó. */
export type VenueRow = {
  club: string; venue: string; name: string | null; rank: "preferred" | "normal";
  ended: boolean; closed: boolean; country_code: string | null;
  capacity: number | null; capacity_rank: "preferred" | "normal" | null; capacity_at: string | null;
};
export type TeamVenue = { team_slug: string; team_key: string; key: string; name: string; country_code: string | null; capacity: number | null };

export const WIKIDATA = "wikidata";
const ENDPOINT = "https://query.wikidata.org/sparql";

export function venueQuery(qids: string[]): string {
  return `SELECT ?club ?venue ?venueLabel ?rank ?end ?closed ?cc ?cap ?capRank ?capDate WHERE {
  VALUES ?club { ${qids.map((q) => `wd:${q}`).join(" ")} }
  ?club p:P115 ?st . ?st ps:P115 ?venue ; wikibase:rank ?rank .
  FILTER(?rank != wikibase:DeprecatedRank)
  OPTIONAL { ?st pq:P582 ?end }
  OPTIONAL { ?venue wdt:P3999|wdt:P576 ?closed }
  OPTIONAL { ?venue wdt:P17/wdt:P297 ?cc }
  OPTIONAL { ?venue p:P1083 ?cs . ?cs ps:P1083 ?cap ; wikibase:rank ?capRank . FILTER(?capRank != wikibase:DeprecatedRank) OPTIONAL { ?cs pq:P585 ?capDate } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
}

type Cell = { value: string } | undefined;
const qid = (c: Cell) => c?.value.slice(c.value.lastIndexOf("/") + 1) ?? "";
const rankOf = (c: Cell) => (c?.value.endsWith("PreferredRank") ? "preferred" : "normal");

export function parseRows(body: unknown): VenueRow[] {
  const bindings = (body as { results?: { bindings?: Record<string, Cell>[] } }).results?.bindings;
  if (!Array.isArray(bindings)) throw new Error("Wikidata trả kết quả không đúng dạng");
  return bindings.map((b) => {
    const label = b.venueLabel?.value ?? null;
    const capacity = b.cap ? Number(b.cap.value) : null;
    return {
      club: qid(b.club), venue: qid(b.venue),
      // Mục chưa có nhãn tiếng Anh thì dịch vụ nhãn trả lại chính mã Q: coi như không có tên.
      name: label && !/^Q\d+$/.test(label) ? label : null,
      rank: rankOf(b.rank), ended: b.end !== undefined, closed: b.closed !== undefined,
      country_code: b.cc && /^[A-Z]{2}$/.test(b.cc.value) ? b.cc.value : null,
      capacity: capacity !== null && Number.isInteger(capacity) && capacity > 0 ? capacity : null,
      capacity_rank: b.capRank ? rankOf(b.capRank) : null, capacity_at: b.capDate?.value ?? null,
    };
  });
}

/**
 * Chọn sân hiện tại của một câu lạc bộ. Bỏ sân đã có ngày thôi dùng hoặc đã đóng cửa; có hạng "ưu tiên" thì chỉ xét hạng đó.
 * Còn đúng một sân mới nhận; còn hai sân trở lên là Wikidata chưa rõ, trả null thay vì chọn bừa.
 */
export function pickVenue(rows: VenueRow[]): { key: string; name: string; country_code: string | null; capacity: number | null } | null {
  const live = rows.filter((r) => !r.ended && !r.closed && r.name !== null);
  const pool = live.some((r) => r.rank === "preferred") ? live.filter((r) => r.rank === "preferred") : live;
  const keys = [...new Set(pool.map((r) => r.venue))];
  if (keys.length !== 1) return null;
  const mine = pool.filter((r) => r.venue === keys[0]);
  return { key: keys[0]!, name: mine[0]!.name!, country_code: mine[0]!.country_code, capacity: pickCapacity(mine) };
}

/** Sức chứa: hạng ưu tiên trước, rồi tới con số có ngày mới nhất. Nhiều con số khác nhau mà không phân biệt được thì để trống. */
export function pickCapacity(rows: VenueRow[]): number | null {
  const known = rows.filter((r) => r.capacity !== null);
  const pool = known.some((r) => r.capacity_rank === "preferred") ? known.filter((r) => r.capacity_rank === "preferred") : known;
  const values = [...new Set(pool.map((r) => r.capacity!))];
  if (values.length === 1) return values[0]!;
  const dated = pool.filter((r) => r.capacity_at !== null).sort((a, b) => b.capacity_at!.localeCompare(a.capacity_at!));
  if (dated.length === 0) return null;
  const newest = [...new Set(dated.filter((r) => r.capacity_at === dated[0]!.capacity_at).map((r) => r.capacity!))];
  return newest.length === 1 ? newest[0]! : null;
}

/** Sân của mọi đội trong bảng `TEAM_QIDS`. `unclear` là đội Wikidata có dữ liệu sân nhưng không chọn được đúng một sân. */
export function teamVenues(rows: VenueRow[], teams = TEAM_QIDS, stale = STALE_ON_WIKIDATA): { venues: TeamVenue[]; unclear: string[] } {
  const venues: TeamVenue[] = [];
  const unclear: string[] = [];
  for (const [team_slug, team_key] of Object.entries(teams)) {
    if (stale[team_slug]) continue;
    const mine = rows.filter((r) => r.club === team_key);
    const venue = pickVenue(mine);
    if (venue) venues.push({ team_slug, team_key, ...venue });
    else unclear.push(team_slug);
  }
  return { venues, unclear };
}

/** Một lần gọi cho tất cả các đội. Wikidata là CC0; dịch vụ truy vấn yêu cầu tự giới thiệu qua User-Agent. */
export async function fetchVenueRows(fetcher: typeof fetch = fetch, teams = TEAM_QIDS): Promise<{ rows: VenueRow[]; raw: unknown; query: string }> {
  const query = venueQuery([...new Set(Object.values(teams))]);
  const res = await fetcher(ENDPOINT, {
    method: "POST",
    headers: { accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded", "user-agent": "sports-data-bot/1.0" },
    body: new URLSearchParams({ query }).toString(),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Wikidata trả ${res.status}`);
  const raw: unknown = await res.json();
  return { rows: parseRows(raw), raw, query };
}
